import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

import { AuthService } from 'src/app/core/auth/auth.service';
import { IconoComponent } from 'src/app/shared/icono/icono.component';
import { GeoService } from 'src/app/core/dispositivo/geo.service';
import { fotoADataUri } from 'src/app/core/dispositivo/imagen';
import { DatoPersonal, MisDatos, MisDatosInput, OrigenUbicacion } from 'src/app/domains/rrhh/rrhh.model';
import { coordenadasDe } from 'src/app/pages/marcacion/deteccion-sucursal.util';
import { CampoFechaComponent } from 'src/app/shared/campos/campo-fecha.component';
import { aIso } from 'src/app/shared/campos/fecha-py';
import { OpcionSeleccion, SelectorComponent } from 'src/app/shared/selector/selector.component';
import { MapaCasaData, MapaCasaDialogComponent, Punto, puntoDeEnlace } from './mapa-casa-dialog.component';
import { RrhhService } from './rrhh.service';

export interface DatosDialogData {
  datos: MisDatos;
  /** Al pedir un vale: solo lo que falta, y todo obligatorio. */
  soloFaltantes: boolean;
}

interface Ciudad {
  id: number;
  descripcion?: string | null;
}

interface UbicacionElegida extends Punto {
  origen: OrigenUbicacion;
  precision?: number;
}

/** Lo que la persona puede corregir aunque ya esté cargado. El resto lo corrige RRHH. */
const CORREGIBLES: readonly DatoPersonal[] = [
  'SEXO',
  'DIRECCION',
  'CIUDAD',
  'EMERGENCIA_NOMBRE',
  'EMERGENCIA_TELEFONO',
  'UBICACION',
];

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Una cara se reconoce de sobra a este tamaño, y la foto pesa ~100 KB. */
const LADO_FOTO = 800;

/** Mismo mínimo que el central para un teléfono. */
export function telefonoValido(texto: string): boolean {
  return texto.replace(/\D/g, '').length >= 6;
}

/**
 * Datos que el funcionario completa por su cuenta.
 *
 * Guarda el propio diálogo y no quien lo abre: si el central rechaza algo, lo
 * escrito sigue en pantalla para corregirlo.
 */
@Component({
  selector: 'frc-datos-dialog',
  standalone: true,
  // Las directivas y no MatDialogModule: el módulo trae su propio MatDialog, y el mapa se abre con el de la app.
  imports: [
    IconoComponent,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatAutocompleteModule,
    CampoFechaComponent,
    SelectorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.soloFaltantes ? 'Completá tus datos' : 'Mis datos' }}</h2>

    <mat-dialog-content>
      @if (data.soloFaltantes) {
        <p class="ayuda">Para pedir un vale necesitamos estos datos. Se cargan una sola vez.</p>
      }

      @if (muestra('DOCUMENTO')) {
        <p class="aviso">Falta tu número de cédula. Lo carga RRHH: avisales para poder pedir el vale.</p>
      }
      @if (muestra('FOTO_PERFIL')) {
        <section class="grupo" aria-label="Foto de perfil">
          <p class="titulo">Foto de perfil</p>
          @if (foto(); as f) {
            <img class="foto" [src]="f" alt="Tu foto" />
          }
          <input #camara type="file" accept="image/*" capture="user" hidden (change)="elegirFoto($event)" />
          <button matButton="outlined" [disabled]="procesandoFoto()" (click)="camara.click()">
            {{ foto() ? 'Sacar otra' : 'Sacar foto' }}
          </button>
          <p class="ayuda">De frente, con buena luz. Después solo la puede cambiar RRHH.</p>
        </section>
      }
      @if (muestra('NACIMIENTO')) {
        <frc-campo-fecha etiqueta="Fecha de nacimiento" [maximo]="hoy"
          [valor]="nacimiento()" (valorChange)="nacimiento.set($event)" />
      }
      @if (muestra('SEXO')) {
        <frc-selector etiqueta="Sexo" [opciones]="sexos"
          [valor]="sexo()" (valorChange)="sexo.set($any($event))" />
      }
      @if (muestra('TELEFONO')) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Teléfono</mat-label>
          <input matInput type="tel" autocomplete="tel" maxlength="30"
            [value]="telefono()" (input)="telefono.set(texto($event))" />
          <mat-hint>Revisalo bien: después solo lo puede cambiar RRHH.</mat-hint>
        </mat-form-field>
      }
      @if (muestraEmail) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Correo (opcional)</mat-label>
          <input matInput type="email" autocomplete="email" maxlength="150" autocapitalize="off"
            [value]="email()" (input)="email.set(texto($event))" />
          <mat-hint [class.aviso]="emailInvalido()">
            {{ emailInvalido() ? 'Revisá el correo: falta algo' : 'Sirve para recuperar tu contraseña. Después solo lo puede cambiar RRHH.' }}
          </mat-hint>
        </mat-form-field>
      }
      @if (muestra('DIRECCION')) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Dirección</mat-label>
          <input matInput autocomplete="street-address" maxlength="300"
            [value]="direccion()" (input)="direccion.set(texto($event))" />
          <mat-hint>Calle, número y barrio</mat-hint>
        </mat-form-field>
      }
      @if (muestra('CIUDAD')) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Ciudad</mat-label>
          <input matInput autocomplete="off" [value]="textoCiudadInicial"
            [matAutocomplete]="ciudades" (input)="escribirCiudad($event)" />
          <mat-autocomplete #ciudades [displayWith]="nombreCiudad" (optionSelected)="ciudad.set($event.option.value)">
            @for (c of opcionesCiudad(); track c.id) {
              <mat-option [value]="c">{{ c.descripcion }}</mat-option>
            }
          </mat-autocomplete>
          <mat-hint>{{ ciudad() ? '' : 'Escribí y elegí tu ciudad de la lista' }}</mat-hint>
        </mat-form-field>
      }
      @if (muestra('EMERGENCIA_NOMBRE') || muestra('EMERGENCIA_TELEFONO')) {
        <section class="grupo" aria-label="Contacto de emergencia">
          <p class="titulo">Contacto de emergencia</p>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Nombre</mat-label>
            <input matInput autocomplete="off" maxlength="150"
              [value]="emergenciaNombre()" (input)="emergenciaNombre.set(texto($event))" />
            <mat-hint>A quién avisar si te pasa algo</mat-hint>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Teléfono</mat-label>
            <input matInput type="tel" autocomplete="off" maxlength="50"
              [value]="emergenciaTelefono()" (input)="emergenciaTelefono.set(texto($event))" />
            @if (emergenciaTelefono().trim() && !telefonoValido(emergenciaTelefono())) {
              <mat-hint class="aviso">Tiene que tener al menos 6 números</mat-hint>
            }
          </mat-form-field>
        </section>
      }
      @if (muestra('UBICACION')) {
        <section class="grupo" aria-label="Ubicación de tu casa">
          <p class="titulo">Ubicación de tu casa</p>
          <button matButton="outlined" [disabled]="buscando()" (click)="usarGps()">
            {{ buscando() ? 'Buscando…' : 'Estoy en mi casa: usar mi ubicación' }}
          </button>
          <button matButton="outlined" [disabled]="buscando()" (click)="marcarEnMapa()">
            No estoy en mi casa: marcarla en el mapa
          </button>
          @if (avisoUbicacion(); as aviso) {
            <div #estadoUbicacion [class]="'estado t-' + aviso.tono" role="status">
              <frc-icono [nombre]="aviso.tono === 'ok' ? 'check' : aviso.tono === 'error' ? 'alerta' : 'reloj'" [tamano]="20" />
              <div>
                <p class="estado-titulo">{{ aviso.texto }}</p>
                @if (aviso.tono === 'ok') {
                  <p class="estado-detalle">Todavía no está guardada: tocá <strong>Guardar</strong> para terminar.</p>
                }
              </div>
            </div>
          }
          @if (mapa(); as url) {
            <a matButton [href]="url" target="_blank" rel="noopener">Ver en el mapa</a>
          }
        </section>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button matButton [disabled]="guardando()" (click)="cerrar()">Cancelar</button>
      <button matButton="filled" [disabled]="!valido() || guardando()" (click)="guardar()">
        {{ guardando() ? 'Guardando…' : 'Guardar' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content {
      display: flex;
      flex-direction: column;
      gap: var(--sp-4);
    }
    /*
      La etiqueta flotante del primer campo se dibuja por encima de su borde y
      el scroll la recorta. Margen y no padding: Material lo fija en 0.
    */
    mat-dialog-content > :first-child { margin-top: var(--sp-2); }
    mat-form-field { width: 100%; }
    .grupo { display: flex; flex-direction: column; gap: var(--sp-3); }
    .titulo { margin: 0; font-weight: var(--fw-medium); }
    .foto {
      width: calc(var(--sp-12) * 3);
      aspect-ratio: 1;
      object-fit: cover;
      align-self: center;
      border-radius: var(--radius-full);
    }
    .ayuda { margin: 0; color: var(--text-soft); font-size: var(--fs-label); }
    .estado {
      display: flex;
      align-items: flex-start;
      gap: var(--sp-2);
      padding: var(--sp-3);
      border: 1px solid currentColor;
      border-radius: var(--radius-md);
      font-size: var(--fs-label);
    }
    .estado p { margin: 0; color: var(--text); }
    .estado-titulo { font-weight: var(--fw-bold); }
    .estado.t-ok { color: var(--ok); background: var(--ok-bg); }
    .estado.t-error { color: var(--warn); background: var(--warn-bg); }
    .estado.t-info { color: var(--info); background: var(--info-bg); }
    .aviso { margin: 0; color: var(--warn); font-size: var(--fs-label); }
  `,
})
export class DatosDialogComponent {
  readonly data = inject<DatosDialogData>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<DatosDialogComponent, MisDatos | undefined>>(MatDialogRef);
  private readonly rrhh = inject(RrhhService);
  private readonly geo = inject(GeoService);
  private readonly dialog = inject(MatDialog);
  private readonly auth = inject(AuthService);

  readonly hoy = aIso(new Date());
  readonly sexos: OpcionSeleccion[] = [
    { valor: 'F', texto: 'Femenino' },
    { valor: 'M', texto: 'Masculino' },
  ];
  /** Opcional y de la cuenta: solo desde Mi cuenta, y solo si todavía no tiene. */
  readonly muestraEmail = !this.data.soloFaltantes && !this.data.datos.email;
  readonly textoCiudadInicial = this.data.datos.ciudad?.descripcion ?? '';

  readonly nacimiento = signal<string | null>(null);
  readonly telefono = signal('');
  readonly sexo = signal<string | null>(this.data.datos.sexo ?? null);
  readonly direccion = signal(this.data.datos.direccion ?? '');
  readonly ciudad = signal<Ciudad | null>(this.data.datos.ciudad ?? null);
  readonly opcionesCiudad = signal<Ciudad[]>([]);
  readonly email = signal('');
  readonly emergenciaNombre = signal(this.data.datos.contactoEmergenciaNombre ?? '');
  readonly emergenciaTelefono = signal(this.data.datos.contactoEmergenciaTelefono ?? '');
  readonly foto = signal<string | null>(null);
  readonly ubicacion = signal<UbicacionElegida | null>(null);

  readonly procesandoFoto = signal(false);
  readonly buscando = signal(false);
  /** Qué pasó con la ubicación: ok = tomada (falta Guardar), info = buscando, error = no se pudo. */
  readonly avisoUbicacion = signal<{ texto: string; tono: 'ok' | 'info' | 'error' } | null>(null);
  private readonly estadoUbicacion = viewChild<ElementRef<HTMLElement>>('estadoUbicacion');
  readonly guardando = signal(false);

  private esperaCiudad: ReturnType<typeof setTimeout> | undefined;
  private busquedaCiudad = 0;

  /** Solo lo que cambió: lo ya cargado no se vuelve a mandar. */
  readonly cambios = computed<MisDatosInput>(() => {
    const { datos } = this.data;
    const r: MisDatosInput = {};
    if (this.nacimiento()) r.nacimiento = this.nacimiento()!;
    if (this.telefono().trim()) r.telefono = this.telefono().trim();
    if (this.sexo() && this.sexo() !== datos.sexo) r.sexo = this.sexo()!;
    const direccion = this.direccion().trim();
    if (direccion && direccion !== datos.direccion) r.direccion = direccion;
    const ciudad = this.ciudad();
    if (ciudad && ciudad.id !== datos.ciudad?.id) r.ciudadId = ciudad.id;
    if (this.email().trim()) r.email = this.email().trim();
    const nombre = this.emergenciaNombre().trim();
    if (nombre && nombre !== datos.contactoEmergenciaNombre) r.contactoEmergenciaNombre = nombre;
    const tel = this.emergenciaTelefono().trim();
    if (tel && tel !== datos.contactoEmergenciaTelefono) r.contactoEmergenciaTelefono = tel;
    if (this.foto()) r.fotoBase64 = this.foto()!;
    const u = this.ubicacion();
    if (u) {
      r.latitud = u.latitud;
      r.longitud = u.longitud;
      r.origenUbicacion = u.origen;
      if (u.precision != null) r.precision = u.precision;
    }
    return r;
  });

  readonly telefonoValido = telefonoValido;
  readonly emailInvalido = computed(() => !!this.email().trim() && !EMAIL.test(this.email().trim()));

  readonly valido = computed(() => {
    const c = this.cambios();
    if (Object.keys(c).length === 0) return false;
    if (c.email != null && !EMAIL.test(c.email)) return false;
    if (c.contactoEmergenciaTelefono != null && !telefonoValido(c.contactoEmergenciaTelefono)) return false;
    if (!this.data.soloFaltantes) return true;
    const cargado: Partial<Record<DatoPersonal, boolean>> = {
      // No se carga acá: no tiene que impedir guardar el resto.
      DOCUMENTO: true,
      NACIMIENTO: c.nacimiento != null,
      SEXO: c.sexo != null,
      DIRECCION: c.direccion != null,
      CIUDAD: c.ciudadId != null,
      TELEFONO: c.telefono != null,
      EMERGENCIA_NOMBRE: c.contactoEmergenciaNombre != null,
      EMERGENCIA_TELEFONO: c.contactoEmergenciaTelefono != null,
      FOTO_PERFIL: c.fotoBase64 != null,
      UBICACION: c.latitud != null,
    };
    // Un código que esta versión no conoce no la deja trabada: lo pide el central.
    return this.data.datos.faltantes.every((f) => cargado[f] ?? true);
  });

  /** Para que la persona confirme que el punto es su casa antes de guardarlo. */
  readonly mapa = computed(() => {
    const u = this.ubicacion();
    const url = u ? `https://www.google.com/maps?q=${u.latitud},${u.longitud}` : this.data.datos.ubicacionUrl;
    return url?.startsWith('https://') ? url : null;
  });

  muestra(dato: DatoPersonal): boolean {
    return (
      this.data.datos.faltantes.includes(dato) ||
      (!this.data.soloFaltantes && CORREGIBLES.includes(dato))
    );
  }

  texto(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  nombreCiudad(c: Ciudad | null): string {
    return c?.descripcion ?? '';
  }

  /** Escribir descarta la ciudad elegida: vale solo lo que se elige de la lista. */
  escribirCiudad(evento: Event): void {
    const texto = this.texto(evento).trim();
    this.ciudad.set(null);
    clearTimeout(this.esperaCiudad);
    const esta = ++this.busquedaCiudad;
    if (texto.length < 2) {
      this.opcionesCiudad.set([]);
      return;
    }
    this.esperaCiudad = setTimeout(() => {
      this.rrhh.ciudades(texto).subscribe({
        // Una respuesta vieja no pisa a la de lo último que se escribió.
        next: (lista) => {
          if (esta === this.busquedaCiudad) this.opcionesCiudad.set((lista ?? []).slice(0, 8));
        },
        error: () => undefined,
      });
    }, 300);
  }

  async elegirFoto(evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    this.procesandoFoto.set(true);
    try {
      this.foto.set(await fotoADataUri(archivo, { ladoMaximo: LADO_FOTO, calidad: 0.8 }));
    } catch {
      this.foto.set(null);
    } finally {
      this.procesandoFoto.set(false);
    }
  }

  async usarGps(): Promise<void> {
    this.buscando.set(true);
    const p = await this.geo.posicionActual((avance) =>
      this.avisoUbicacion.set({ texto: avance.mensaje, tono: avance.estado === 'error' ? 'error' : 'info' }),
    );
    this.buscando.set(false);
    if (p) {
      this.ubicacion.set({ latitud: p.latitud, longitud: p.longitud, origen: 'GPS', precision: p.precision });
      this.avisoTomada(`Ubicación tomada con el GPS (±${Math.round(p.precision)} m)`);
    } else if (this.avisoUbicacion()?.tono !== 'error') {
      this.avisoUbicacion.set({ texto: 'No se pudo obtener la ubicación. Revisá el permiso.', tono: 'error' });
    }
  }

  /** Verde y a la vista: en el teléfono el aviso puede quedar abajo del todo. */
  private avisoTomada(texto: string): void {
    this.avisoUbicacion.set({ texto, tono: 'ok' });
    setTimeout(() => this.estadoUbicacion()?.nativeElement.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
  }

  async marcarEnMapa(): Promise<void> {
    const sucursal = coordenadasDe(this.auth.sucursal()?.localizacion);
    const casa = this.ubicacion() ?? puntoDeEnlace(this.data.datos.ubicacionUrl);
    const inicio = casa ?? (sucursal ? { latitud: sucursal.lat, longitud: sucursal.lng } : null);
    const ref = this.dialog.open<MapaCasaDialogComponent, MapaCasaData, Punto | undefined>(
      MapaCasaDialogComponent,
      {
        data: { inicio, irAMiUbicacion: !casa },
        width: '100vw',
        maxWidth: '100vw',
        height: '100dvh',
        maxHeight: '100dvh',
        panelClass: 'frc-mapa-panel',
        autoFocus: 'first-tabbable',
        restoreFocus: true,
      },
    );
    const punto = await firstValueFrom(ref.afterClosed());
    if (punto) {
      this.ubicacion.set({ ...punto, origen: 'MAPA' });
      this.avisoTomada('Ubicación marcada en el mapa');
    }
  }

  guardar(): void {
    if (!this.valido() || this.guardando()) {
      return;
    }
    this.guardando.set(true);
    this.ref.disableClose = true;
    this.rrhh.guardarMisDatos(this.cambios()).subscribe({
      next: (datos) => this.ref.close(datos),
      error: () => {
        this.guardando.set(false);
        this.ref.disableClose = false;
      },
    });
  }

  cerrar(): void {
    this.ref.close(undefined);
  }
}
