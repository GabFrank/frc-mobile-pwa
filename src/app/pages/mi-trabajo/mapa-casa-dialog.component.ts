import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type * as Leaflet from 'leaflet';

import { GeoService } from 'src/app/core/dispositivo/geo.service';
import { IconoComponent } from 'src/app/shared/icono/icono.component';

export interface Punto {
  latitud: number;
  longitud: number;
}

export interface MapaCasaData {
  /** Dónde arranca el mapa: lo ya cargado o la sucursal. Sin nada, todo el país. */
  inicio: Punto | null;
  /** Sin casa cargada: se acerca solo a donde está el teléfono, para no arrancar en el país entero. */
  irAMiUbicacion?: boolean;
}

/** Un resultado del buscador, con el nombre ya recortado para la pantalla. */
export interface LugarEncontrado extends Punto {
  nombre: string;
}

/** Con menos zoom el pin tapa varias casas: no se acepta. */
export const ZOOM_MINIMO_PARA_MARCAR = 17;
const PARAGUAY: Punto = { latitud: -23.44, longitud: -58.44 };
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
/** La política de uso de Nominatim pide una búsqueda por segundo como máximo. */
const ESPERA_ENTRE_BUSQUEDAS_MS = 1100;
/** Busca sola cuando se deja de escribir este tiempo: no hace falta el botón del teclado. */
export const PAUSA_AL_ESCRIBIR_MS = 2000;

/** Las coordenadas del enlace que arma el central (`…/maps?q=lat,lng`), o null. */
export function puntoDeEnlace(url: string | null | undefined): Punto | null {
  const m = /[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url ?? '');
  return m ? { latitud: Number(m[1]), longitud: Number(m[2]) } : null;
}

/** «-24.064024, -54.307917»: seis decimales son unos 10 cm, y se puede pegar tal cual en Google Maps. */
export function coordenadaLegible(p: Punto): string {
  return `${p.latitud.toFixed(6)}, ${p.longitud.toFixed(6)}`;
}

/** El nombre de la capa con la que se abre el mapa, igual que en el desktop. */
export const CAPA_INICIAL = 'Google Maps';

/**
 * Las mismas capas, en el mismo orden, que los mapas del desktop
 * (`ubicacion-marcacion` y `list-mapas`). Todo por https: la PWA se sirve así
 * y el navegador no deja pasar las teselas por http.
 */
export function capasDelMapa(L: typeof Leaflet): Record<string, Leaflet.Layer> {
  const esri = (servicio: string, opciones: Leaflet.TileLayerOptions, parametros = '') =>
    L.tileLayer(
      `https://server.arcgisonline.com/ArcGIS/rest/services/${servicio}/MapServer/tile/{z}/{y}/{x}${parametros}`,
      { maxZoom: 19, ...opciones },
    );
  return {
    OpenStreetMap: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }),
    'Satelital + Nombres': L.layerGroup([
      // Muy de cerca Esri no tiene foto en el interior y manda un cartel gris. Abajo va la del
      // zoom 17, que está en todos lados, agrandada; `blankTile=false` cambia el cartel por un 404.
      esri('World_Imagery', { maxNativeZoom: 17, zIndex: 1, attribution: 'Tiles &copy; Esri' }),
      esri('World_Imagery', { minZoom: 18, zIndex: 2 }, '?blankTile=false'),
      esri('Reference/World_Boundaries_and_Places', { zIndex: 3 }),
      esri('Reference/World_Transportation', { zIndex: 4 }),
    ]),
    [CAPA_INICIAL]: L.tileLayer('https://mt0.google.com/vt/lyrs=m&hl=es&x={x}&y={y}&z={z}', {
      maxZoom: 19,
      attribution: '&copy; Google Maps',
    }),
  };
}

/** Nominatim devuelve «Calle, Barrio, Distrito, Departamento, CP, Paraguay»: alcanza con lo primero. */
export function nombreCorto(nombreCompleto: string): string {
  return nombreCompleto.split(',').map((p) => p.trim()).filter(Boolean).slice(0, 3).join(', ');
}

/**
 * Para quien completa sus datos fuera de su casa (por ejemplo, en la oficina
 * el día de vales): busca el barrio y mueve el mapa hasta dejar el pin sobre
 * su casa. El central guarda que fue marcada a mano, no por GPS.
 *
 * Leaflet y su CSS se cargan recién al abrir: no los paga quien nunca lo usa.
 */
@Component({
  selector: 'frc-mapa-casa-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pantalla">
      <form class="buscador" role="search" (submit)="$event.preventDefault(); buscarYa()">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Buscar barrio, calle o lugar</mat-label>
          <input matInput autocomplete="off" enterkeyhint="search"
            [value]="texto()" (input)="escribir($any($event.target).value)" />
        </mat-form-field>
        <button matIconButton type="submit" aria-label="Buscar"
          [disabled]="texto().trim().length < 3 || buscando()">
          <frc-icono nombre="buscar" />
        </button>
      </form>
      @if (aviso(); as a) {
        <p class="ayuda" role="status">{{ a }}</p>
      }
      @if (resultados().length) {
        <ul class="resultados" aria-label="Lugares encontrados">
          @for (r of resultados(); track $index) {
            <li><button type="button" (click)="ir(r)">{{ r.nombre }}</button></li>
          }
        </ul>
      }

      <div class="lienzo">
        <div #mapa class="mapa"></div>
        <span class="pin" aria-hidden="true"><frc-icono nombre="home" [tamano]="20" /></span>
        @if (cargando()) {
          <p class="cargando">Cargando el mapa…</p>
        }
      </div>

      @if (coordenada(); as c) {
        <p class="coordenada"><frc-icono nombre="home" [tamano]="20" /> {{ c }}</p>
      }
      <p class="ayuda">
        {{ zoom() < zoomMinimo
          ? 'Acercá el mapa con dos dedos hasta ver las casas.'
          : 'Mové el mapa hasta que la punta del pin quede sobre tu casa.' }}
      </p>
      <div class="acciones">
        <button matButton type="button" (click)="ref.close(undefined)">Cancelar</button>
        <button matButton="filled" type="button" [disabled]="cargando() || zoom() < zoomMinimo"
          (click)="aceptar()">Esta es mi casa</button>
      </div>
    </div>
  `,
  styles: `
    .pantalla {
      display: flex;
      flex-direction: column;
      gap: var(--sp-2);
      height: 100%;
      padding: var(--sp-3);
      box-sizing: border-box;
    }
    .buscador { display: flex; align-items: center; gap: var(--sp-1); }
    .buscador mat-form-field { flex: 1; }
    .resultados { list-style: none; margin: 0; padding: 0; max-height: 30%; overflow: auto; }
    .resultados button {
      width: 100%;
      text-align: left;
      padding: var(--sp-2);
      background: none;
      border: 0;
      border-bottom: 1px solid var(--border);
      color: inherit;
      font: inherit;
    }
    .lienzo { position: relative; flex: 1; min-height: 0; }
    .mapa { position: absolute; inset: 0; }
    /* La punta del pin es el centro del mapa: es lo que se guarda. */
    .pin {
      position: absolute;
      left: 50%;
      top: 50%;
      display: grid;
      place-items: center;
      box-sizing: border-box;
      width: calc(var(--sp-8) + var(--sp-1));
      height: calc(var(--sp-8) + var(--sp-1));
      /* Girado, la punta queda a media diagonal (70,7 %) del centro del cuadrado: 50 + 70,7. */
      transform: translate(-50%, -120.7%) rotate(-45deg);
      transform-origin: center;
      border-radius: 50% 50% 50% 0;
      background: var(--brand-fill);
      color: var(--on-tono);
      border: 2px solid var(--on-tono);
      pointer-events: none;
      z-index: 500;
    }
    .pin frc-icono { transform: rotate(45deg); }
    .coordenada {
      display: flex;
      align-items: center;
      gap: var(--sp-1);
      margin: 0;
      font-family: var(--font-num);
      user-select: text;
    }
    .cargando { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; }
    .ayuda { margin: 0; color: var(--text-soft); font-size: var(--fs-label); }
    .acciones { display: flex; justify-content: flex-end; gap: var(--sp-2); }
  `,
})
export class MapaCasaDialogComponent {
  readonly data = inject<MapaCasaData>(MAT_DIALOG_DATA);
  readonly ref = inject<MatDialogRef<MapaCasaDialogComponent, Punto | undefined>>(MatDialogRef);
  private readonly elemento = viewChild.required<ElementRef<HTMLElement>>('mapa');

  readonly zoomMinimo = ZOOM_MINIMO_PARA_MARCAR;
  readonly texto = signal('');
  readonly resultados = signal<LugarEncontrado[]>([]);
  readonly aviso = signal<string | null>(null);
  readonly buscando = signal(false);
  readonly cargando = signal(true);
  readonly zoom = signal(0);
  /** Lo que está bajo la punta del pin. Null hasta que haya mapa. */
  private readonly centro = signal<Punto | null>(null);
  readonly coordenada = computed(() => {
    const c = this.centro();
    return c ? coordenadaLegible(c) : null;
  });

  private readonly geo = inject(GeoService);
  private mapa: Leaflet.Map | null = null;
  private tamano: ResizeObserver | null = null;
  /** Ya movió el mapa o buscó: la ubicación del teléfono no lo saca de ahí. */
  private tocado = false;
  private ultimaBusqueda = 0;
  /** El último texto buscado: no se repite la misma búsqueda. */
  private buscado = '';
  private pausa: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => void this.montar());
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.pausa);
      this.tamano?.disconnect();
      this.mapa?.remove();
      this.mapa = null;
    });
  }

  private async montar(): Promise<void> {
    try {
      const [modulo] = await Promise.all([import('leaflet'), cargarEstilos()]);
      const L = ((modulo as unknown as { default?: typeof Leaflet }).default ?? modulo) as typeof Leaflet;
      const inicio = this.data.inicio;
      const mapa = L.map(this.elemento().nativeElement, { zoomControl: true }).setView(
        [(inicio ?? PARAGUAY).latitud, (inicio ?? PARAGUAY).longitud],
        inicio ? 16 : 6,
      );
      const capas = capasDelMapa(L);
      capas[CAPA_INICIAL].addTo(mapa);
      const control = L.control.layers(capas).addTo(mapa);
      // Leaflet lo titula «Layers».
      control.getContainer()?.querySelector('a')?.setAttribute('title', 'Cambiar el tipo de mapa');
      // Tocar un punto lo lleva bajo el pin.
      mapa.on('click', (e: Leaflet.LeafletMouseEvent) => mapa.panTo(e.latlng));
      mapa.on('zoomend', () => this.zoom.set(mapa.getZoom()));
      const seguirCentro = () => {
        const c = mapa.getCenter();
        this.centro.set({ latitud: c.lat, longitud: c.lng });
      };
      mapa.on('move', seguirCentro);
      seguirCentro();
      mapa.on('dragstart zoomstart', () => (this.tocado = true));
      this.zoom.set(mapa.getZoom());
      this.mapa = mapa;
      // El lienzo cambia de alto al abrirse el diálogo, con el teclado y con los avisos o resultados.
      // Sin avisarle, Leaflet deja teselas grises y su centro ya no es el punto que marca el pin.
      this.tamano = new ResizeObserver(() => mapa.invalidateSize({ animate: false }));
      this.tamano.observe(this.elemento().nativeElement);
      if (this.data.irAMiUbicacion) {
        void this.irAMiUbicacion(mapa);
      }
    } catch {
      this.aviso.set('No se pudo cargar el mapa. Revisá la conexión y volvé a abrirlo.');
    } finally {
      this.cargando.set(false);
    }
  }

  private async irAMiUbicacion(mapa: Leaflet.Map): Promise<void> {
    const buscando = 'Buscando dónde estás…';
    this.aviso.set(buscando);
    const p = await this.geo.posicionAproximada();
    if (this.aviso() === buscando) {
      this.aviso.set(null);
    }
    if (this.tocado || this.mapa !== mapa) {
      return;
    }
    if (!p) {
      this.aviso.set('No pudimos saber dónde estás. Escribí tu barrio o tu ciudad arriba.');
      return;
    }
    // Lejos de la precisión de una casa, igual deja el mapa en el barrio.
    mapa.setView([p.latitud, p.longitud], p.precision <= 150 ? ZOOM_MINIMO_PARA_MARCAR : 15);
  }

  escribir(valor: string): void {
    this.tocado = true;
    this.texto.set(valor);
    clearTimeout(this.pausa);
    this.pausa = setTimeout(() => void this.buscar(), PAUSA_AL_ESCRIBIR_MS);
  }

  /** Enter o la lupa: sin esperar la pausa. */
  buscarYa(): void {
    clearTimeout(this.pausa);
    this.buscado = '';
    void this.buscar();
  }

  async buscar(): Promise<void> {
    const q = this.texto().trim();
    if (q.length < 3 || this.buscando() || q === this.buscado) {
      return;
    }
    this.buscado = q;
    const espera = this.ultimaBusqueda + ESPERA_ENTRE_BUSQUEDAS_MS - Date.now();
    if (espera > 0) {
      await new Promise((r) => setTimeout(r, espera));
    }
    this.buscando.set(true);
    this.ultimaBusqueda = Date.now();
    this.aviso.set(null);
    try {
      const params = new URLSearchParams({
        q,
        format: 'jsonv2',
        countrycodes: 'py',
        limit: '6',
        'accept-language': 'es',
      });
      const c = this.mapa?.getCenter();
      if (c) {
        // Prioriza lo cercano a donde está el mapa, sin descartar el resto.
        params.set('viewbox', `${c.lng - 1},${c.lat + 1},${c.lng + 1},${c.lat - 1}`);
      }
      const respuesta = await fetch(`${NOMINATIM}?${params}`);
      if (!respuesta.ok) {
        throw new Error(String(respuesta.status));
      }
      const lugares = (await respuesta.json()) as { lat: string; lon: string; display_name: string }[];
      this.resultados.set(
        lugares.map((l) => ({
          latitud: Number(l.lat),
          longitud: Number(l.lon),
          nombre: nombreCorto(l.display_name),
        })),
      );
      if (!lugares.length) {
        this.aviso.set('No encontramos ese lugar. Probá con el barrio o la ciudad, o mové el mapa a mano.');
      }
    } catch {
      this.buscado = '';
      this.resultados.set([]);
      this.aviso.set('No se pudo buscar. Mové el mapa a mano hasta tu casa.');
    } finally {
      this.buscando.set(false);
      // Si siguió escribiendo mientras buscaba, busca lo nuevo.
      if (this.texto().trim() !== q) {
        void this.buscar();
      }
    }
  }

  ir(lugar: LugarEncontrado): void {
    this.tocado = true;
    this.resultados.set([]);
    this.mapa?.setView([lugar.latitud, lugar.longitud], ZOOM_MINIMO_PARA_MARCAR);
  }

  aceptar(): void {
    const c = this.mapa?.getCenter();
    if (c && this.zoom() >= ZOOM_MINIMO_PARA_MARCAR) {
      this.ref.close({ latitud: c.lat, longitud: c.lng });
    }
  }
}

let estilos: Promise<void> | null = null;

/** El CSS de Leaflet se copia a `leaflet/` (angular.json) y se agrega una sola vez. */
function cargarEstilos(): Promise<void> {
  estilos ??= new Promise<void>((resolver, rechazar) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'leaflet/leaflet.css';
    link.onload = () => resolver();
    link.onerror = () => {
      estilos = null;
      link.remove();
      rechazar(new Error('leaflet.css'));
    };
    document.head.appendChild(link);
  });
  return estilos;
}
