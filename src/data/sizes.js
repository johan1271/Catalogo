// Reference tables. They are approximate: brands size differently, which is why
// every product can carry its own `nota_talla` in the sheet.
//
// The strings below are customer-facing, so they stay in Spanish.

export const SIZE_GUIDES = {
  top: {
    title: 'Blusas, camisas y chaquetas',
    howToMeasure: [
      'Busto: en la parte más ancha, con la cinta paralela al piso.',
      'Cintura: en la parte más angosta del torso, sin apretar.',
    ],
    columns: ['Talla', 'Busto (cm)', 'Cintura (cm)', 'US', 'EU'],
    rows: [
      ['XS', '80 – 84', '62 – 66', '0 – 2', '32 – 34'],
      ['S', '85 – 89', '67 – 71', '4 – 6', '36'],
      ['M', '90 – 95', '72 – 77', '8 – 10', '38 – 40'],
      ['L', '96 – 102', '78 – 84', '12 – 14', '42 – 44'],
      ['XL', '103 – 110', '85 – 92', '16 – 18', '46 – 48'],
      ['XXL', '111 – 118', '93 – 100', '20 – 22', '50 – 52'],
    ],
  },
  bottom: {
    title: 'Jeans, pantalones, shorts y faldas',
    howToMeasure: [
      'Cintura: donde normalmente te queda el botón del jean.',
      'Cadera: en la parte más ancha, unos 20 cm bajo la cintura.',
      'Truco: mide un jean que te quede bien, acostado y de lado a lado en la cintura, y multiplica por 2.',
    ],
    columns: ['Talla', 'Jean', 'Cintura (cm)', 'Cadera (cm)', 'US'],
    rows: [
      ['XS', '24 – 26', '62 – 66', '86 – 90', '0 – 2'],
      ['S', '27 – 28', '67 – 71', '91 – 95', '4 – 6'],
      ['M', '29 – 30', '72 – 77', '96 – 101', '8 – 10'],
      ['L', '31 – 32', '78 – 84', '102 – 108', '12 – 14'],
      ['XL', '33 – 34', '85 – 92', '109 – 115', '16 – 18'],
      ['XXL', '36 – 38', '93 – 100', '116 – 122', '20 – 22'],
    ],
  },
  footwear: {
    title: 'Calzado',
    howToMeasure: [
      'Párate sobre una hoja con el talón contra la pared y marca la punta del dedo más largo.',
      'Mide del borde de la hoja a la marca, en centímetros. Hazlo al final del día, que es cuando el pie está más ancho.',
    ],
    columns: ['COL / MX', 'US', 'EU', 'UK', 'Largo del pie (cm)'],
    rows: [
      ['34', '5', '35', '2.5', '22.0'],
      ['35', '5.5', '36', '3', '22.5'],
      ['36', '6', '37', '4', '23.0'],
      ['37', '7', '38', '4.5', '23.5'],
      ['38', '7.5', '39', '5.5', '24.5'],
      ['39', '8.5', '40', '6', '25.0'],
      ['40', '9', '41', '7', '25.5'],
      ['41', '10', '42', '7.5', '26.5'],
      ['42', '10.5', '43', '8.5', '27.0'],
    ],
  },
};
