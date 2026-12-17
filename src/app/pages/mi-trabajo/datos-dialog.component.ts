import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { GeoService, Posicion } from 'src/app/core/dispositivo/geo.service';
import { DatoPersonal, MisDatos, MisDatosInput } from 'src/app/domains/rrhh/rrhh.model';
import { CampoFechaComponent } from 'src/app/shared/campos/campo-fecha.component';
import { aIso } from 'src/app/shared/campos/fecha-py';
import { OpcionSeleccion, SelectorComponent } from 'src/app/shared/selector/selector.component';
import { RrhhService } from './rrhh.service';

export interface DatosDialogData {
  datos: MisDatos;
  /** Al pedir un vale: solo lo que falta, y todo obligatorio. */
  soloFaltantes: boolean;
}

/** Lo que la persona puede corregir aunque ya esté cargado. El resto lo corrige RRHH. */
const CORREGIBLES: readonly DatoPersonal[] = ['SEXO', 'DIRECCION', 'UBICACION'];

/** Google Maps comparte «Mi casa https://maps.app.goo.gl/…»: sirve solo el enlace. */
export function enlaceDe(texto: string): string {
  return /https:\/\/\S+/i.exec(texto)?.[0] ?? texto.trim();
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
  imports: [
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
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
      @if (muestra('DIRECCION')) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Dirección</mat-label>
          <input matInput autocomplete="street-address" maxlength="300"
            [value]="direccion()" (input)="direccion.set(texto($event))" />
          <mat-hint>Calle, número y barrio</mat-hint>
        </mat-form-field>
      }
      @if (muestra('UBICACION')) {
        <section class="ubicacion" aria-label="Ubicación de tu casa">
          <p class="titulo">Ubicación de tu casa</p>
          <button matButton="outlined" [disabled]="buscando()" (click)="usarGps()">
            {{ buscando() ? 'Buscando…' : 'Estoy en mi casa: usar mi ubicación' }}
          </button>
          @if (avisoGps(); as aviso) {
            <p class="ayuda" role="status">{{ aviso }}</p>
          }
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>O pegá el enlace de Google Maps</mat-label>
            <input matInput inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
              [value]="enlace()" (input)="escribirEnlace($event)" />
            <mat-hint>En Google Maps, tocá tu casa → Compartir → Copiar</mat-hint>
          </mat-form-field>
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
    .ubicacion { display: flex; flex-direction: column; gap: var(--sp-3); }
    .titulo { margin: 0; font-weight: var(--fw-medium); }
    .ayuda { margin: 0; color: var(--text-soft); font-size: var(--fs-label); }
    .aviso { margin: 0; color: var(--warn); font-size: var(--fs-label); }
  `,
})
export class DatosDialogComponent {
  readonly data = inject<DatosDialogData>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<DatosDialogComponent, MisDatos | undefined>>(MatDialogRef);
  private readonly rrhh = inject(RrhhService);
  private readonly geo = inject(GeoService);

  readonly hoy = aIso(new Date());
  readonly sexos: OpcionSeleccion[] = [
    { valor: 'F', texto: 'Femenino' },
    { valor: 'M', texto: 'Masculino' },
  ];

  readonly nacimiento = signal<string | null>(null);
  readonly telefono = signal('');
  readonly sexo = signal<string | null>(this.data.datos.sexo ?? null);
  readonly direccion = signal(this.data.datos.direccion ?? '');
  readonly enlace = signal('');
  readonly posicion = signal<Posicion | null>(null);

  readonly buscando = signal(false);
  readonly avisoGps = signal<string | null>(null);
  readonly guardando = signal(false);

  /** Solo lo que cambió: lo ya cargado no se vuelve a mandar. */
  readonly cambios = computed<MisDatosInput>(() => {
    const { datos } = this.data;
    const r: MisDatosInput = {};
    if (this.nacimiento()) r.nacimiento = this.nacimiento()!;
    if (this.telefono().trim()) r.telefono = this.telefono().trim();
    if (this.sexo() && this.sexo() !== datos.sexo) r.sexo = this.sexo()!;
    const direccion = this.direccion().trim();
    if (direccion && direccion !== datos.direccion) r.direccion = direccion;
    const p = this.posicion();
    if (p) {
      r.latitud = p.latitud;
      r.longitud = p.longitud;
    } else if (this.enlace().trim()) {
      r.ubicacionUrl = enlaceDe(this.enlace());
    }
    return r;
  });

  readonly valido = computed(() => {
    const c = this.cambios();
    if (!this.data.soloFaltantes) {
      return Object.keys(c).length > 0;
    }
    const cargado: Record<DatoPersonal, boolean> = {
      // No se carga acá: no tiene que impedir guardar el resto.
      DOCUMENTO: true,
      NACIMIENTO: c.nacimiento != null,
      SEXO: c.sexo != null,
      DIRECCION: c.direccion != null,
      TELEFONO: c.telefono != null,
      UBICACION: c.latitud != null || c.ubicacionUrl != null,
    };
    return Object.keys(c).length > 0 && this.data.datos.faltantes.every((f) => cargado[f]);
  });

  /** Para que la persona confirme que el punto es su casa antes de guardarlo. */
  readonly mapa = computed(() => {
    const { latitud, longitud, ubicacionUrl } = this.cambios();
    const url =
      latitud != null
        ? `https://www.google.com/maps?q=${latitud},${longitud}`
        : (ubicacionUrl ?? this.data.datos.ubicacionUrl);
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

  /** Escribir un enlace descarta el punto del GPS: vale lo último que se eligió. */
  escribirEnlace(evento: Event): void {
    this.enlace.set(this.texto(evento));
    this.posicion.set(null);
    this.avisoGps.set(null);
  }

  async usarGps(): Promise<void> {
    this.buscando.set(true);
    this.posicion.set(null);
    const p = await this.geo.posicionActual((avance) => this.avisoGps.set(avance.mensaje));
    this.buscando.set(false);
    if (p) {
      this.enlace.set('');
      this.posicion.set(p);
      this.avisoGps.set(`Ubicación tomada (±${Math.round(p.precision)} m). Revisala en el mapa.`);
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
