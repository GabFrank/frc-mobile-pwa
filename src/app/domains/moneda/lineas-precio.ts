import { formatearCantidad, formatearImporte } from 'src/app/generic/utils/moneda.util';
import { banderaDeMoneda } from './bandera-moneda';
import type { Moneda } from './moneda.model';
import { referenciaDePrecio } from './precio-moneda';

/** Un importe que el central ya convirtió a `moneda`. */
export interface PrecioConvertido {
  moneda: Pick<Moneda, 'id' | 'denominacion' | 'simbolo'>;
  decimales: number;
  monto: number;
}

/** Un renglón de precio del kiosco, listo para mostrar. */
export interface LineaPrecio {
  texto: string;
  bandera: string | null;
  /** `false` en la moneda en que está cargado el precio. */
  convertida: boolean;
}

/** Las monedas del kiosco, en el orden en que se muestran. Otra moneda no sale. */
const ORDEN = ['GUARANI', 'REAL', 'DOLAR'].map((denominacion) => banderaDeMoneda({ denominacion }));

/**
 * Los precios que ve el cliente: el primero va en grande y el resto debajo.
 *
 * Va el guaraní arriba aunque el precio esté en dólares. Sin guaraní —falló
 * la conversión—, arriba queda el precio en su moneda. La moneda propia sale
 * tal cual está cargada, nunca ida y vuelta por la cotización.
 */
export function lineasDePrecio(datos: {
  monto: number | null;
  /** La moneda del precio; `null` = la de la empresa. */
  propia: Moneda | null;
  empresa: Moneda | null;
  convertidos: readonly PrecioConvertido[];
}): LineaPrecio[] {
  const { monto, propia, empresa, convertidos } = datos;
  const ref = referenciaDePrecio(propia, empresa);
  const original: LineaPrecio = {
    texto: formatearImporte(monto, ref.moneda, ref.simbolo),
    bandera: banderaDeMoneda(propia ?? empresa ?? { denominacion: 'GUARANI' }),
    convertida: false,
  };

  const lineas = ORDEN.map((bandera): LineaPrecio | null => {
    if (bandera === original.bandera) {
      return original;
    }
    const c = convertidos.find((x) => banderaDeMoneda(x.moneda) === bandera);
    if (!c) {
      return null;
    }
    const simbolo = bandera === ORDEN[0] ? '₲' : (c.moneda.simbolo ?? '');
    return { texto: `${simbolo} ${formatearCantidad(c.monto, c.decimales)}`.trim(), bandera, convertida: true };
  });

  const visibles = lineas.filter((l): l is LineaPrecio => l != null);
  return lineas[0] ? visibles : [original, ...visibles.filter((l) => l !== original)];
}
