export interface MenuItem {
  name: string;
  description?: string;
  price?: string;
  image?: string;
  options?: { quantity: string; unit?: string; price?: string }[];
}

export interface MenuCategory {
  name: string;
  subtitle?: string;
  isPromo?: boolean;
  items: MenuItem[];
}

export const menuData: MenuCategory[] = [
  {
    name: "Promos",
    isPromo: true,
    items: [
      {
        name: "Doble Cheese",
        description:
          "1 Pizza con doble mozzarella, tocineta y pepperoni + Refresco 1 Lt. (Grande 33cm)",
        price: "$11,50",
        image:
          "https://images.unsplash.com/photo-1593504049359-74330189a345?w=800&q=80",
      },
      {
        name: "Especial",
        description:
          "Pizza de mozzarella, maíz y tocineta + Refresco 1,5 Lts. (Gigante 40cm)",
        price: "$12,00",
        image:
          "https://images.unsplash.com/photo-1660950187362-bc250656e17d?w=800&q=80",
      },
      {
        name: "Contigo",
        description:
          "1 Margarita + 1 Charcutera + Refresco 1 Lt. (Grande 33cm)",
        price: "$18,00",
        image:
          "https://images.unsplash.com/photo-1571997478779-2adcbbe9ab2f?w=800&q=80",
      },
      {
        name: "Combo Perros Calientes",
        description:
          "4 perros calientes completos + papas fritas o tequeños para compartir. Para 4 personas.",
        price: "$12,50",
        image:
          "https://images.unsplash.com/photo-1613514785940-daed07799d9b?w=800&q=80",
      },
    ],
  },
  {
    name: "Entradas",
    items: [
      {
        name: "Tequeños de la Casa",
        description:
          "Crujientes palitos de masa rellenos de queso blanco fundido, dorados hasta alcanzar el punto perfecto.",
        options: [
          { quantity: "8", unit: "UND", price: "$5,50" },
          { quantity: "12", unit: "UND", price: "$9,50" },
          { quantity: "25", unit: "UND", price: "$16,00" },
        ],
      },
      {
        name: "Bruschettas",
        description:
          "Rebañadas de pan crujiente casero con aceite de oliva virgen extra, tomates frescos, ajo, jamon y queso gratinado.",
        options: [
          { quantity: "4", unit: "UND", price: "$5,50" },
          { quantity: "8", unit: "UND", price: "$9,50" },
        ],
      },
      {
        name: "Dedos de Mozzarella",
        description:
          "Trozos alargados de queso mozzarella rebozados y fritos hasta lograr una costra dorada con interior cremoso.",
        options: [
          { quantity: "5", unit: "UND", price: "$6,00" },
          { quantity: "8", unit: "UND", price: "$9,00" },
        ],
      },
      {
        name: "Buñuelos de Yuca",
        description:
          "Bolitas crujientes de yuca frita, doradas por fuera y suaves por dentro. Perfectas para picar.",
        options: [
          { quantity: "4", unit: "UND", price: "$4,50" },
          { quantity: "8", unit: "UND", price: "$7,50" },
        ],
      },
      {
        name: "Papas a la Francesa",
        description:
          "Papas cortadas en bastones, fritas al punto ideal: crocantes por fuera y suaves por dentro.",
        price: "$3,25",
      },
      {
        name: "Ración de Papas Fritas",
        description:
          "Generosa porción de papas fritas doradas y crujientes, perfectas para acompañar cualquier plato.",
        price: "$3,25",
      },
      {
        name: "Salchipapas",
        description:
          "Generosa porción de papas fritas acompañadas de salchicha dorada en rodajas, bañadas con salsas de la casa.",
        price: "$6,00",
      },
      {
        name: "Tender de Pollo",
        description:
          "Tiras de pechuga de pollo empanizadas y doradas, crujientes por fuera y jugosas por dentro.",
        options: [
          { quantity: "6", unit: "UND", price: "$9,50" },
        ],
      },
      {
        name: "Alas de Pollo de la Casa",
        description:
          "Alitas jugosas cocinadas a la perfección. Elige tu salsa: BBQ ahumada · Miel mostaza · Ajo parmesano.",
        options: [
          { quantity: "8", unit: "PZAS", price: "$9,00" },
          { quantity: "12", unit: "PZAS", price: "$11,50" },
          { quantity: "16", unit: "PZAS", price: "$14,00" },
          { quantity: "24", unit: "PZAS", price: "$22,00" },
        ],
      },
      {
        name: "Carpaccio",
        description:
          "Finas lonjas de lomito premium crudo, acompañadas de champiñones frescos, rúcula y lascas de parmesano. Aderezado con salsa pesto, salsa César y un toque de aceite de oliva extra virgen.",
        price: "$12,50",
      },
      {
        name: "Carpaccio + Focaccia",
        description:
          "Finas lonjas de lomito premium crudo, acompañadas de champiñones frescos, rúcula y lascas de parmesano. Aderezado con salsa pesto, salsa César y un toque de aceite de oliva extra virgen. Servido con focaccia artesanal recién horneada.",
        price: "$14,50",
      },
    ],
  },
  {
    name: "Burgers",
    items: [
      {
        name: "La Rookie",
        description:
          "Para los más pequeños: 120 g de carne con jamon, queso, lechuga, tomate y crujiente papa hilo.",
        price: "$6,99",
      },
      {
        name: "La Brava",
        description:
          "¼ de libra de carne a la parrilla con lechuga, tomate, salsas y papas fritas.",
        price: "$8,50",
      },
      {
        name: "La Crispy Fighter",
        description:
          "Pollo crispy crujiente con lechuga, tomate, salsas y papas fritas.",
        price: "$9,50",
      },
      {
        name: "La Demoledora",
        description:
          "Todo lo de la normal + huevo frito, tocineta crocante y cebolla crispy. Acompañada de papas fritas.",
        price: "$9,50",
      },
      {
        name: "La Demoledora Crispy",
        description:
          "Pollo crispy con huevo frito, tocineta crocante y cebolla crispy. Acompañada de papas fritas.",
        price: "$10,50",
      },
      {
        name: "La Coliseo",
        description:
          "Carne a la parrilla con todos los toppings y el doble de sabor. Acompañada de papas fritas.",
        price: "$12,50",
      },
      {
        name: "La Coliseo Crispy",
        description:
          "Pollo crispy con todos los toppings y el doble de sabor. Acompañada de papas fritas.",
        price: "$13,50",
      },
    ],
  },
  {
    name: "Hot Dogs",
    items: [
      {
        name: "Perro Caliente",
        description:
          "Pan suave, salchicha jugosa, repollo fresco, cilantro aromático, cebolla crujiente, queso amarillo rallado y salsas variadas.",
        price: "$3,25",
      },
      {
        name: "Perro Caliente Especial",
        description:
          "Nuestro clásico con extra de queso rallado, tocineta, papas hilo y salsas premium de la casa.",
        price: "$4,25",
      },
    ],
  },
  {
    name: "Pizzas",
    subtitle: "Disponibles en 3 tamaños: Pequeña · Mediana · Grande",
    items: [
      {
        name: "La Guardiana",
        description:
          "Pimientos, champiñones, cebolla, aceitunas y tomate fresco sobre base de mozzarella.",
        options: [
          { quantity: "Pequeña", price: "$7,50" },
          { quantity: "Mediana", price: "$10,50" },
          { quantity: "Grande", price: "$13,00" },
        ],
      },
      {
        name: "La Implacable",
        description:
          "Selección de embutidos premium: jamon, salami y chorizo con mozzarella fundida.",
        options: [
          { quantity: "Pequeña", price: "$9,00" },
          { quantity: "Mediana", price: "$11,50" },
          { quantity: "Grande", price: "$14,50" },
        ],
      },
      {
        name: "El Invicto",
        description:
          "Pepperoni, jamon, salami, anchoas, pimientos, champiñones, cebolla, aceitunas, maiz y doble mozzarella.",
        options: [
          { quantity: "Pequeña", price: "$10,50" },
          { quantity: "Mediana", price: "$13,50" },
          { quantity: "Grande", price: "$18,00" },
        ],
      },
      {
        name: "El Rival",
        description:
          "Clásica con abundante pepperoni y mozzarella derretida sobre salsa de tomate.",
        options: [
          { quantity: "Pequeña", price: "$7,50" },
          { quantity: "Mediana", price: "$10,00" },
          { quantity: "Grande", price: "$12,50" },
        ],
      },
      {
        name: "La Arena",
        description:
          "Pepperoni generoso con doble capa de mozzarella fundida. Para los amantes del queso.",
        options: [
          { quantity: "Pequeña", price: "$8,00" },
          { quantity: "Mediana", price: "$10,50" },
          { quantity: "Grande", price: "$13,50" },
        ],
      },
      {
        name: "La Basica",
        description:
          "Salsa, queso y jamón.",
        options: [
          { quantity: "Pequeña", price: "$5,50" },
          { quantity: "Mediana", price: "$9,50" },
          { quantity: "Grande", price: "$12,50" },
        ],
      },
      {
        name: "Pizza Charcutería",
        description:
          "Selección de embutidos y quesos variados sobre base de mozzarella. Un festín de sabores para los amantes de la charcutería.",
        options: [
          { quantity: "Pequeña", price: "$7,00" },
          { quantity: "Mediana", price: "$9,00" },
          { quantity: "Grande", price: "$12,00" },
        ],
      },
    ],
  },
  {
    name: "Platos",
    subtitle:
      "Todos los platos incluyen 2 contornos a elección: Yuca · Papas Fritas · Ensalada Mixta · Arroz · Puré",
    items: [
      {
        name: "Milanesa de Pollo a la Plancha",
        description:
          "Crujiente milanesa de pollo dorada a la plancha, con un empanizado perfecto que sella la jugosidad de la pechuga. Servida con dos contornos a tu elección.",
        price: "$10,50",
      },
      {
        name: "Milanesa de Pollo al Ajillo",
        description:
          "Milanesa de pollo dorada a la plancha, bañada generosamente en nuestra salsa al ajillo con ajo dorado y un toque de hierbas frescas.",
        price: "$11,00",
      },
      {
        name: "Milanesa de Pollo en Salsa 4 Quesos",
        description:
          "Milanesa de pollo gratinada con una irresistible salsa cremosa de cuatro quesos fundidos, dorada al horno hasta lograr una costra burbujeante.",
        price: "$11,50",
      },
      {
        name: "Milanesa de Pollo a la Parmesana",
        description:
          "Milanesa de pollo cubierta con salsa napolitana casera y queso parmesano gratinado al horno, con un toque de albahaca fresca.",
        price: "$11,50",
      },
      {
        name: "Parrilla Mixta Personal",
        description:
          "Generosa selección a la brasa: carne de res, pollo y chorizo de ajo, acompañados de papa, yuca, ensalada mixta, aguacate y queso llanero asado.",
        price: "$18,00",
      },
      {
        name: "Parrilla Mixta para 2",
        description:
          "Abundante parrillada para compartir en pareja: doble porción de carne de res, pollo y chorizo de ajo, con papa, yuca, ensalada mixta, aguacate y queso llanero asado.",
        price: "$28,00",
      },
      {
        name: "Parrilla Mixta Familiar",
        description:
          "Espectacular parrillada para toda la familia: cuádruple porción de carne de res, pollo y chorizo de ajo, acompañada de papa, yuca, ensalada mixta, aguacate y queso llanero asado.",
        price: "$45,00",
      },
      {
        name: "Solomo de Cuerito Nacional",
        description:
          "Tierno solomo con su capa de cuerito crocante, asado lentamente a la brasa hasta lograr el punto perfecto entre lo crujiente y lo jugoso.",
        price: "$14,50",
      },
    ],
  },
  {
    name: "Pastas",
    subtitle: "Elige tu salsa favorita:",
    items: [
      {
        name: "Napolitana",
        description:
          "Salsa clásica de tomate con albahaca y un toque de ajo.",
        price: "$8,00",
      },
      {
        name: "Bolonesa",
        description:
          "Salsa de carne molida cocinada lentamente con tomate y hierbas.",
        price: "$9,00",
      },
      {
        name: "Puttanesca",
        description:
          "Tomate, aceitunas negras, alcaparras y un toque picante.",
        price: "$9,50",
      },
      {
        name: "Rojas al Horno",
        description:
          "Pasta gratinada al horno con salsa roja y queso fundido.",
        price: "$10,00",
      },
      {
        name: "Pesto",
        description:
          "Salsa fresca de albahaca, ajo, piñones y parmesano.",
        price: "$9,50",
      },
      {
        name: "Carbonara",
        description:
          "Cremosa salsa con huevo, queso parmesano y tocineta crocante.",
        price: "$10,00",
      },
      {
        name: "De la Casa",
        description:
          "Nuestra receta exclusiva, una creación especial del chef.",
        price: "$10,50",
      },
      {
        name: "Pasta Kids",
        description:
          "Media porción perfecta para los más pequeños, disponible con cualquier salsa.",
        price: "$6,00",
      },
      {
        name: "Pastichos",
        description:
          "Capas de pasta rellenas y gratinadas con queso. Disponible en version Tradicional (carne) y Berenjena.",
        price: "$9,50",
      },
    ],
  },
  {
    name: "Familiares",
    subtitle: "Ideales para compartir en grupo, familia o celebraciones.",
    items: [
      {
        name: "Combo Perros Calientes",
        description:
          "4 perros calientes completos + papas fritas o tequeños para compartir. Para 4 personas.",
        price: "$12,50",
      },
      {
        name: "Combo de Hamburguesas",
        description:
          "2 hamburguesas La Brava (¼ de libra con papas fritas c/u) + 2 refrescos 350ml. Para 2 personas.",
        price: "$18,00",
      },
      {
        name: "Combo Hamburguesas + Hot Dogs",
        description:
          "2 hamburguesas La Brava con papas fritas + 2 perros calientes completos + 1 refresco 1,5L. Para 4 personas.",
        price: "$23,00",
      },
      {
        name: "Combo de Pizzas",
        description:
          "2 pizzas grandes a tu elección + 1 refresco 1,5L. Para 4 personas.",
        price: "$25,00",
      },
      {
        name: "Combo Pizzas + Hot Dogs",
        description:
          "1 pizza grande a tu elección + 4 perros calientes completos + papas fritas + 1 refresco 1,5L. Para 4 personas.",
        price: "$26,00",
      },
      {
        name: "Combo Pizzas + Hamburguesas",
        description:
          "1 pizza grande a tu elección + 2 hamburguesas La Brava con papas fritas + 1 refresco 1,5L. Para 4 personas.",
        price: "$29,00",
      },
      {
        name: "Combo Pizza + Hamburguesas + Hot Dogs",
        description:
          "1 pizza grande a tu elección + 2 hamburguesas La Brava con papas fritas + 2 perros calientes completos + 1 refresco 1,5L. Para 4-6 personas.",
        price: "$35,00",
      },
      {
        name: "Parrilla Mixta Picada Familiar",
        description:
          "Tabla con variedad de cortes de res, pollo y chorizo picados a la brasa, acompañados de yuca frita, papas fritas, guasacaca y salsas de la casa. Para 4-5 personas.",
        price: "$41,00",
      },
      {
        name: "Pollo a la Broaster Familiar",
        description:
          "Piezas de pollo crujiente estilo broaster, acompañadas de papas fritas y ensalada de repollo.",
        options: [
          { quantity: "4", unit: "piezas", price: "$14,25" },
          { quantity: "8", unit: "piezas", price: "$25,50" },
          { quantity: "10", unit: "piezas", price: "$30,00" },
          { quantity: "12", unit: "piezas", price: "$34,50" },
          { quantity: "16", unit: "piezas", price: "$46,40" },
        ],
      },
    ],
  },
  {
    name: "Bebidas y Alcohol",
    items: [
      {
        name: "Ración de Hielo en Cava",
        description: "Ración de hielo servida en cava para enfriar tus bebidas.",
        price: "$2,00",
      },
      {
        name: "Tobo de Cerveza",
        description: "11 unidades de cerveza.",
        price: "$10,50",
      },
      {
        name: "Polar Light Lata 250ml",
        price: "$1,50",
      },
      {
        name: "Polar Light Lata 355ml",
        price: "$1,75",
      },
      {
        name: "Polar Pilsen Lata 250ml",
        price: "$1,50",
      },
      {
        name: "Polar Pilsen Lata 355ml",
        price: "$1,75",
      },
      {
        name: "Solera Light Lata 250ml",
        price: "$1,50",
      },
      {
        name: "Solera Bohemia Lata 250ml",
        price: "$1,75",
      },
      {
        name: "Caroreña Verano Lata 250ml",
        price: "$2,00",
      },
      {
        name: "Sangría La Que Manda Tinta 1.75L",
        price: "$9,50",
      },
      {
        name: "Sangría Caroreña Tinta 1.75L",
        price: "$10,50",
      },
      {
        name: "Maltín Polar 222ml",
        price: "$1,00",
      },
      {
        name: "Rockstar 355ml",
        price: "$1,50",
      },
      {
        name: "Servicio de Whiskey Old Parr",
        price: "$53",
      },
      {
        name: "Servicio de Whiskey Buchanan's 12 Años",
        price: "$58",
      },
      {
        name: "Servicio de Whiskey Grand",
        price: "$32",
      },
      {
        name: "Servicio de Whisky The Famous Grouse",
        price: "$42",
      },
      {
        name: "Servicio de Whisky Cattos",
        price: "$27",
      },
      {
        name: "Servicio de Ron Santa Teresa 1796 Edición Cacao",
        price: "$58",
      },
      {
        name: "Servicio de Ron Santa Teresa 1796",
        price: "$47",
      },
      {
        name: "Servicio de Ron Santa Teresa Linaje",
        price: "$32",
      },
      {
        name: "Servicio de Descorche de Whiskey",
        price: "$16",
      },
      {
        name: "Servicio de Descorche de RON",
        description: "Coca-Cola/Pepsi y hielo incluidos.",
        price: "$8,50",
      },
      {
        name: "Ron Santa Teresa Gran Reserva",
      },
      {
        name: "Cerveza Pilsen Botella",
        price: "$1,00",
      },
      {
        name: "Cerveza Light Botella",
        price: "$1,00",
      },
      {
        name: "Solera Azul Botella",
        price: "$1,00",
      },
      {
        name: "Solera Verde Botella",
        price: "$1,25",
      },
      {
        name: "Caja de Cerveza",
        description: "24 cervezas frías.",
        price: "$21",
      },
      {
        name: "Caja de Cerveza Grande",
        description: "36 cervezas frías.",
        price: "$32",
      },
      {
        name: "Media Caja",
        description: "12 cervezas frías.",
        price: "$17",
      },
    ],
  },
  {
    name: "Refrescos y Jugos",
    items: [
      {
        name: "Pepsi / 7UP / Golden 350ml",
        price: "$1,25",
      },
      {
        name: "7UP 1L",
        price: "$1,25",
      },
      {
        name: "Manzanita Golden 1L",
        price: "$1,25",
      },
      {
        name: "Pepsi 1L",
        price: "$1,50",
      },
      {
        name: "Pepsi 1.5L",
        price: "$2,25",
      },
      {
        name: "Pepsi 2L",
        price: "$2,50",
      },
      {
        name: "Pepsi Lata 355ml",
        price: "$2,00",
      },
      {
        name: "7UP Lata 355ml",
        price: "$2,00",
      },
      {
        name: "Lipton Durazno 500ml",
        price: "$3,25",
      },
      {
        name: "Gatorade Frutas Tropical 500ml",
        price: "$3,25",
      },
      {
        name: "Gatorade Mandarina 500ml",
        price: "$3,25",
      },
      {
        name: "Gatorade Manzana 500ml",
        price: "$3,25",
      },
      {
        name: "Yuki-Pak Pera 250ml",
        price: "$2,00",
      },
      {
        name: "Yuki-Pak Manzana 250ml",
        price: "$2,00",
      },
      {
        name: "Yukery Naranja 250ml",
        price: "$2,00",
      },
      {
        name: "Yukery Manzana 250ml",
        price: "$2,00",
      },
      {
        name: "Yukery Lata 355ml",
        price: "$2,75",
      },
    ],
  },
  {
    name: "Aguas y Sodas",
    items: [
      {
        name: "Minalba Agua 355ml",
        price: "$1,25",
      },
      {
        name: "Minalba Agua 600ml",
        price: "$1,50",
      },
      {
        name: "Minalba Agua Sin Gas 1.5L",
        price: "$3,25",
      },
      {
        name: "Minalba Sparkling Original 500ml",
        price: "$2,25",
      },
      {
        name: "Minalba Sparkling Limón 500ml",
        price: "$2,25",
      },
      {
        name: "Minalba Sparkling Toronja 500ml",
        price: "$2,25",
      },
      {
        name: "Minalba Sparkling Soda Lata 355ml",
        price: "$2,25",
      },
    ],
  },
];
