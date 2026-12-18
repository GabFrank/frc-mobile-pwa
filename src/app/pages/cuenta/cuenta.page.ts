import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';

import { ActualizacionService } from 'src/app/core/actualizacion/actualizacion.service';
import { InstalacionService } from 'src/app/core/actualizacion/instalacion.service';
import { PushService } from 'src/app/core/notificaciones/push.service';
import { AuthService } from 'src/app/core/auth/auth.service';
import { FOTO_VISIBLE_KEY, guardarBandera, leerBandera } from 'src/app/core/auth/auth.tokens';
import { SesionDispositivoService } from 'src/app/core/auth/sesion-dispositivo.service';
import { ServerConfigService } from 'src/app/core/config/server-config.service';
import { Tema, TemaService } from 'src/app/core/tema/tema.service';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';
import { faltantesLegibles, MisDatos } from 'src/app/domains/rrhh/rrhh.model';
import { fechaLegible } from 'src/app/generic/utils/dateUtils';
import { DatosDialogComponent, DatosDialogData } from 'src/app/pages/mi-trabajo/datos-dialog.component';
import { RrhhService } from 'src/app/pages/mi-trabajo/rrhh.service';
import { IconoComponent } from 'src/app/shared/icono/icono.component';
import { DatoComponent } from 'src/app/shared/layout/dato.component';
import { PaginaComponent } from 'src/app/shared/layout/pagina.component';
import { SeccionComponent } from 'src/app/shared/layout/seccion.component';
import { OpcionSeleccion, SelectorComponent } from 'src/app/shared/selector/selector.component';

@Component({
  selector: 'frc-cuenta',
  standalone: true,
  imports: [
    PaginaComponent,
    SeccionComponent,
    DatoComponent,
    SelectorComponent,
    MatButtonModule,
    IconoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <frc-pagina titulo="Mi cuenta" [conEscaner]="false">
      <frc-seccion titulo="Sesión" [panel]="true">
        <frc-dato etiqueta="Usuario" [valor]="auth.usuario()?.nickname ?? '—'" />
        <frc-dato etiqueta="Persona" [valor]="auth.usuario()?.persona?.nombre ?? '—'" />
        <frc-dato etiqueta="Sucursal" [valor]="auth.sucursal()?.nombre ?? '—'" />
      </frc-seccion>

      <!--
        Dirección, sexo, ciudad, contacto de emergencia y ubicación los corrige
        la persona. Teléfono, nacimiento, correo y foto solo se completan si
        están vacíos: una vez cargados, como el documento, son del legajo de
        RRHH. Quien no es funcionario no tiene «Editar»: el central no le
        responde misDatosMobile.
      -->
      @if (persona(); as p) {
        <frc-seccion titulo="Mis datos" [panel]="true">
          @if (misDatos(); as d) {
            @if (faltan(); as que) {
              <p class="aviso-datos">Te falta cargar {{ que }}. Con todo completo vas a poder pedir vales.</p>
              <button matButton="filled" (click)="editarDatos(d)">Completar mis datos</button>
            }
            @if (foto(); as f) {
              <div class="foto-fila">
                @if (fotoVisible()) {
                  <img class="foto" [src]="f" alt="Tu foto de perfil" />
                }
                <button matButton type="button" [attr.aria-pressed]="fotoVisible()" (click)="alternarFoto()">
                  <span class="con-icono">
                    <frc-icono [nombre]="fotoVisible() ? 'ocultar' : 'ver'" [tamano]="20" />
                    {{ fotoVisible() ? 'Ocultar foto' : 'Ver mi foto' }}
                  </span>
                </button>
              </div>
            }
          }
          <frc-dato etiqueta="Documento" [valor]="misDatos()?.documento || p.documento || '—'" />
          <frc-dato etiqueta="Apodo" [valor]="p.apodo || '—'" />
          <frc-dato etiqueta="Teléfono" [valor]="misDatos()?.telefono || p.telefono || '—'" />
          <frc-dato etiqueta="Email" [valor]="misDatos()?.email || p.email || auth.usuario()?.email || '—'" />
          <frc-dato etiqueta="Nacimiento" [valor]="nacimiento()" />
          <!-- Ciudad lleva descripcion, no nombre, a diferencia de Sucursal. -->
          <frc-dato etiqueta="Ciudad" [valor]="misDatos()?.ciudad?.descripcion || p.ciudad?.descripcion || '—'" />
          @if (misDatos(); as d) {
            <frc-dato etiqueta="Sexo" [valor]="d.sexo === 'F' ? 'Femenino' : d.sexo === 'M' ? 'Masculino' : '—'" />
            <frc-dato etiqueta="Dirección" [valor]="d.direccion || '—'" />
            <frc-dato etiqueta="Contacto de emergencia"
              [valor]="d.contactoEmergenciaNombre ? d.contactoEmergenciaNombre + ' · ' + (d.contactoEmergenciaTelefono || '—') : '—'" />
            <frc-dato etiqueta="Ubicación de tu casa">
              @if (d.ubicacionUrl) {
                <a matButton [href]="d.ubicacionUrl" target="_blank" rel="noopener">Ver en el mapa</a>
              } @else {
                <span class="estado-nota">Sin cargar</span>
              }
            </frc-dato>
            @if (!faltan()) {
              <button matButton (click)="editarDatos(d)">Editar mis datos</button>
            }
          }
        </frc-seccion>
      }

      <frc-seccion titulo="Seguridad" [panel]="true">
        <frc-dato etiqueta="Contraseña">
          <button matButton (click)="irAContrasena()">Cambiar contraseña</button>
        </frc-dato>
      </frc-seccion>

      <frc-seccion titulo="Preferencias" [panel]="true">
        <frc-dato etiqueta="Tema">
          <frc-selector
            etiqueta="Tema"
            [opciones]="temas"
            [valor]="tema.tema()"
            (valorChange)="cambiarTema($event)"
          />
        </frc-dato>
        <frc-dato etiqueta="Notificaciones">
          <button matButton (click)="irAPreferencias()">Configurar</button>
        </frc-dato>
        <!--
          Push es distinto de las preferencias de arriba: aquellas eligen QUÉ
          se notifica, esto habilita que llegue con la app cerrada. Se piden
          por separado porque el permiso del navegador se quema si se pide sin
          que la persona lo haya buscado.
        -->
        <frc-dato etiqueta="Avisos con la app cerrada">
          @switch (push.estado()) {
            @case ('activo') {
              <span class="estado-ok">Activados en este dispositivo</span>
            }
            @case ('desactivado') {
              <button matButton [disabled]="push.trabajando()" (click)="activarPush()">
                {{ push.trabajando() ? 'Activando…' : 'Activar' }}
              </button>
            }
            @case ('bloqueado') {
              <span class="estado-nota">Bloqueados por el navegador. Se habilitan desde sus ajustes de sitio.</span>
            }
            @case ('requiereInstalar') {
              <span class="estado-nota">En iPhone hace falta instalar la app primero.</span>
            }
            @case ('sinConfigurar') {
              <span class="estado-nota">Todavía no configurados en el servidor.</span>
            }
            @default {
              <span class="estado-nota">Este navegador no los soporta.</span>
            }
          }
        </frc-dato>
        <!--
          El rostro se registra una vez y sirve para marcar entrada. Vive en
          Preferencias y no en Sesión porque es del dispositivo y de la
          persona, no de la sesión abierta.
        -->
        <frc-dato etiqueta="Mi rostro">
          <button matButton (click)="irARostro()">Registrar</button>
        </frc-dato>
      </frc-seccion>

      <frc-seccion titulo="Aplicación" [panel]="true">
        <!--
          El cambio de servidor vivía solo en el login. Con la sesión abierta
          no había forma de llegar: para apuntar el teléfono a otra instancia
          había que cerrar sesión primero, y quien no lo sabía creía que la
          app estaba clavada en un servidor.
        -->
        <frc-dato etiqueta="Servidor">
          <button matButton (click)="cambiarServidor()">{{ servidor.baseUrl() }}</button>
        </frc-dato>
        <!--
          La versión es el número de package.json, que va a manejar
          semantic-release. Mientras no exista, se muestra la fecha como
          sustituto y se aclara, para que nadie lea una fecha creyendo que es
          una versión publicada.
        -->
        <!--
          Instalar: solo se ofrece si el navegador dijo que se puede. En iOS
          no hay prompt y se explica el camino, porque un botón que no hace
          nada es peor que no tener botón.
        -->
        @if (!instalacion.instalada()) {
          @if (instalacion.sePuedeInstalar()) {
            <frc-dato etiqueta="Instalar">
              <button matButton="filled" (click)="instalar()">Instalar la app</button>
            </frc-dato>
          } @else if (instalacion.esIOS()) {
            <frc-dato etiqueta="Instalar" valor="Compartir → Añadir a inicio" />
          }
        }
        <frc-dato etiqueta="Versión" [valor]="version()" />
        <frc-dato etiqueta="Compilación" [valor]="compilacion()" />

        @if (actualizacion.disponible(); as nueva) {
          <frc-dato etiqueta="Actualización">
            <button matButton="filled" [disabled]="aplicando()" (click)="actualizar()">
              {{ aplicando() ? 'Aplicando…' : 'Actualizar a ' + nueva }}
            </button>
          </frc-dato>
        } @else {
          <frc-dato etiqueta="Actualización">
            <button matButton [disabled]="buscando()" (click)="buscar()">
              {{ buscando() ? 'Buscando…' : 'Buscar' }}
            </button>
          </frc-dato>
        }
      </frc-seccion>

      <button matButton="outlined" class="salir" (click)="salir()">Cerrar sesión</button>
    </frc-pagina>
  `,
  styles: `
    .salir { align-self: stretch; margin-top: var(--sp-4); }
    .estado-ok { font-size: var(--fs-label); color: var(--ok); }
    .estado-nota { font-size: var(--fs-caption); color: var(--text-mute); text-align: right; }
    .aviso-datos { margin: 0; color: var(--warn); }
    /* Sin esto el ícono se apoya en la línea base del texto y queda más arriba. */
    .con-icono { display: inline-flex; align-items: center; gap: var(--sp-1); }
    .foto-fila { display: flex; flex-direction: column; align-items: center; gap: var(--sp-2); }
    /* Círculo recortado al centro: la cámara entrega 3:4. */
    .foto {
      width: calc(var(--sp-12) * 3);
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--radius-full);
    }
  `,
})
export class CuentaPage {
  readonly auth = inject(AuthService);
  readonly servidor = inject(ServerConfigService);
  readonly tema = inject(TemaService);
  readonly actualizacion = inject(ActualizacionService);
  readonly instalacion = inject(InstalacionService);
  readonly push = inject(PushService);
  private readonly dialogo = inject(DialogoService);
  private readonly sesionDispositivo = inject(SesionDispositivoService);
  private readonly notificacion = inject(NotificacionService);
  private readonly router = inject(Router);
  private readonly rrhh = inject(RrhhService);

  readonly buscando = signal(false);
  readonly aplicando = signal(false);

  /** Los tres estados reales de `TemaService`. La UI solo ofrecía dos. */
  readonly temas: OpcionSeleccion[] = [
    { valor: 'sistema', texto: 'Del sistema' },
    { valor: 'claro', texto: 'Claro' },
    { valor: 'oscuro', texto: 'Oscuro' },
  ];

  readonly persona = computed(() => this.auth.usuario()?.persona ?? null);

  /** Sin hora: una fecha de nacimiento es un día, no un instante. */
  readonly nacimiento = computed(
    () =>
      fechaLegible(this.misDatos()?.nacimiento ?? this.persona()?.nacimiento, { conHora: false }) ??
      '—',
  );

  /** `null` mientras carga, si falla o si el usuario no es funcionario. */
  readonly misDatos = signal<MisDatos | null>(null);
  /** Data URI de la foto de perfil, si tiene. */
  readonly foto = signal<string | null>(null);
  readonly fotoVisible = signal(leerBandera(FOTO_VISIBLE_KEY));
  /** Lo que falta para pedir vales, para leer; vacío si está todo. */
  readonly faltan = computed(() => faltantesLegibles(this.misDatos()?.faltantes ?? []));

  constructor() {
    this.rrhh.misDatos(false).subscribe({
      next: (d) => this.mostrar(d),
      error: () => undefined,
    });
  }

  private mostrar(d: MisDatos): void {
    this.misDatos.set(d);
    if (d.tieneFoto && !this.foto()) {
      this.rrhh.miFoto().subscribe({ next: (f) => this.foto.set(f), error: () => undefined });
    }
  }

  alternarFoto(): void {
    const nuevo = !this.fotoVisible();
    this.fotoVisible.set(nuevo);
    guardarBandera(FOTO_VISIBLE_KEY, nuevo);
  }

  async editarDatos(datos: MisDatos): Promise<void> {
    const guardado = await this.dialogo.abrir<DatosDialogComponent, DatosDialogData, MisDatos>(
      DatosDialogComponent,
      { datos, soloFaltantes: false },
    );
    if (guardado) {
      this.mostrar(guardado);
    }
  }

  cambiarTema(valor: unknown): void {
    this.tema.establecer(valor as Tema);
  }

  irAPreferencias(): void {
    void this.router.navigate(['/notificaciones/preferencias']);
  }

  async instalar(): Promise<void> {
    if (await this.instalacion.instalar()) {
      this.notificacion.ok('App instalada.');
    }
  }

  irAContrasena(): void {
    void this.router.navigate(['/cuenta/contrasena']);
  }

  irARostro(): void {
    void this.router.navigate(['/cuenta/rostro']);
  }

  /**
   * El permiso del navegador se pide **acá**, con un toque de por medio.
   *
   * Pedirlo al arrancar lo bloquea de una en Chrome y en Safari, y no vuelve a
   * preguntar nunca en ese dispositivo: el permiso queda quemado.
   */
  async activarPush(): Promise<void> {
    const ok = await this.push.activar();
    if (ok) {
      this.notificacion.ok('Vas a recibir avisos aunque la app esté cerrada.');
    } else if (this.push.error()) {
      this.notificacion.warn(this.push.error()!);
    }
  }

  /**
   * Apunta la app a otra instancia del central.
   *
   * ⚠️ **Cierra la sesión, y hay que decirlo antes.** El token de la
   * instancia vieja no vale en la nueva, y `ServerConfigService` lo borra
   * junto con el usuario. Sin el aviso, quien cambia de servidor ve la
   * pantalla de login y cree que la app lo expulsó.
   */
  async cambiarServidor(): Promise<void> {
    const actual = this.servidor.baseUrl();
    const nuevo = await this.dialogo.pedirTexto({
      titulo: 'Servidor',
      etiqueta: 'URL del servidor',
      valor: actual,
      ayuda: 'Ejemplo: http://172.25.1.200:8081',
      tipo: 'url',
    });
    if (!nuevo || nuevo === actual) {
      return;
    }

    const ok = await this.dialogo.confirmar({
      titulo: 'Cambiar de servidor',
      mensaje:
        'Vas a salir de la sesión: la credencial de este servidor no sirve en el otro. ' +
        'Después vas a tener que volver a entrar.',
      confirmar: 'Cambiar y salir',
    });
    if (!ok) {
      return;
    }

    this.servidor.cambiarServidor(nuevo);
    // El servicio ya borró las claves de sesión; queda vaciar el estado en
    // memoria y sacar al usuario de las pantallas protegidas.
    await this.auth.logout();
  }

  /** `v1.2.3-alpha.4`, o la fecha con aclaración mientras no haya versionado. */
  version(): string {
    const sello = this.actualizacion.instalada;
    return sello.provisoria ? sello.etiqueta + ' (sin versionar)' : sello.etiqueta;
  }

  /** El commit, y la fecha cuando no está ya ocupando el lugar de la versión. */
  compilacion(): string {
    const sello = this.actualizacion.instalada;
    return sello.provisoria ? sello.commit : sello.commit + ' · ' + sello.fecha;
  }

  /**
   * Busca a mano.
   *
   * Existe porque el aviso automático se puede postergar, y porque alguien que
   * sabe que salió un arreglo no tiene por qué esperar a que le pregunten.
   */
  async buscar(): Promise<void> {
    this.buscando.set(true);
    const hay = await this.actualizacion.consultar();
    this.buscando.set(false);
    if (!hay && this.actualizacion.disponible() == null) {
      this.notificacion.ok('Ya estás en la última versión.');
    }
  }

  async actualizar(): Promise<void> {
    this.aplicando.set(true);
    await this.actualizacion.aplicar();
    // Si la aplicación salió bien, esto no llega a verse: la app se recarga.
    this.aplicando.set(false);
  }

  async salir(): Promise<void> {
    const ok = await this.dialogo.confirmar({
      titulo: 'Cerrar sesión',
      mensaje: 'Vas a volver a la pantalla de inicio de sesión.',
      confirmar: 'Cerrar sesión',
    });
    if (ok) {
      // Antes de limpiar: sin el token ya no se puede hablar con el central.
      await this.sesionDispositivo.cerrar(this.auth.usuario());
      await this.auth.logout();
    }
  }
}
