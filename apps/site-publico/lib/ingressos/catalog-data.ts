import type { GamificationRule } from "@/components/catalog/types"

export type IngressosDeckTab = "parques-vip" | "meia-entrada"

export interface IngressosTicket {
  id: string
  name: string
  description: string
  price: number
  originalPrice?: number
  image: string
  features: string[]
  location: string
  duration: string
  ageGroup: string
  discount?: number
  popular?: boolean
  tab?: IngressosDeckTab
  ghostBenefitText?: string
  gamification?: GamificationRule
}

export const INGRESSOS_TICKETS: IngressosTicket[] = [
  {
    id: "hot-park",
    name: "Hot Park",
    description:
      "Aventura e relaxamento no maior parque de águas quentes do Brasil! Toboáguas radicais e praia do cerrado.",
    price: 189,
    originalPrice: 220,
    discount: 14,
    image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=960&h=640&fit=crop&q=80",
    features: ["Toboáguas radicais", "Piscinas termais", "Rio lento", "Área infantil", "Restaurantes"],
    location: "Rio Quente - GO",
    duration: "Dia inteiro",
    ageGroup: "Todas as idades",
    popular: true,
    ghostBenefitText: "Economize R$ 31 • Pix ou 6x sem juros",
  },
  {
    id: "diroma-acqua-park",
    name: "diRoma Acqua Park",
    description: "Diversão aquática para todas as idades com toboáguas emocionantes e piscinas de ondas incríveis.",
    price: 75,
    originalPrice: 95,
    discount: 21,
    image: "https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=960&h=640&fit=crop&q=80",
    features: ["Toboáguas variados", "Piscina de ondas", "Área kids", "Bar molhado", "Espreguiçadeiras"],
    location: "Caldas Novas - GO",
    duration: "Dia inteiro",
    ageGroup: "Todas as idades",
  },
  {
    id: "sunset-edition",
    name: "Ingresso VIP - Sunset Edition",
    description: "Acesso prioritário no entardecer, lounge exclusivo e vista panorâmica do pôr do sol.",
    price: 320,
    originalPrice: 420,
    discount: 24,
    image: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=960&h=640&fit=crop&q=80",
    features: ["Acesso prioritário", "Sunset Lounge", "Welcome drink", "Área VIP"],
    location: "Rio Quente - GO",
    duration: "Tarde/Noite",
    ageGroup: "Todas as idades",
    popular: true,
    ghostBenefitText: "6x sem juros no cartão",
    gamification: {
      requiredPoints: 500,
      tierLabel: "Clube VIP",
      unlockHint:
        "Acumule 500 pts RSV para liberar o Ingresso VIP — Sunset Edition",
    },
  },
  {
    id: "ingresso-noturno",
    name: "Ingresso Noturno - Sunset Edition",
    description: "Música ao vivo, iluminação cênica nas piscinas aquecidas e atmosfera relaxante.",
    price: 150,
    originalPrice: 190,
    discount: 21,
    image: "https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=960&h=640&fit=crop&q=80",
    features: ["Piscinas iluminadas", "Música ao vivo", "Bares temáticos"],
    location: "Caldas Novas - GO",
    duration: "Noturno",
    ageGroup: "Todas as idades",
  },
  {
    id: "cabana-vip",
    name: "Cabana Exclusiva (Área VIP)",
    description: "Espaço privativo com atendimento de garçom exclusivo, espreguiçadeiras e frigobar.",
    price: 150,
    originalPrice: 200,
    discount: 25,
    image: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=960&h=640&fit=crop&q=80",
    features: ["Garçom exclusivo", "Frigobar abastecido", "Sofás e espreguiçadeiras", "Toalhas"],
    location: "Rio Quente - GO",
    duration: "Diária",
    ageGroup: "Todas as idades",
    gamification: {
      requiredPoints: 800,
      tierLabel: "Clube VIP Ouro",
      unlockHint:
        "Acumule 800 pts RSV para liberar a Cabana Exclusiva (Área VIP)",
    },
  },
  {
    id: "water-park",
    name: "Water Park",
    description: "Parque aquático moderno com toboáguas radicais, piscina com ondas e tirolesa aquática.",
    price: 120,
    originalPrice: 150,
    discount: 20,
    image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=960&h=640&fit=crop&q=80",
    features: ["Toboáguas modernos", "Piscina com ondas", "Tirolesa aquática", "Área gourmet"],
    location: "Caldas Novas - GO",
    duration: "Dia inteiro",
    ageGroup: "Todas as idades",
  },
  {
    id: "lagoa-termas",
    name: "Lagoa Termas Parque",
    description: "A fonte histórica das águas quentes cercada por natureza preservada e tranquilidade.",
    price: 75,
    originalPrice: 95,
    discount: 21,
    image: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=960&h=640&fit=crop&q=80",
    features: ["Águas termais naturais", "Trilhas ecológicas", "Área de descanso", "Lanchonete"],
    location: "Caldas Novas - GO",
    duration: "Dia inteiro",
    ageGroup: "Todas as idades",
  },
  {
    id: "meia-entrada-idoso",
    tab: "meia-entrada",
    name: "Meia Entrada - Idoso (60+)",
    description: "Benefício garantido por lei federal para visitantes com 60 anos ou mais.",
    price: 95,
    originalPrice: 190,
    discount: 50,
    image: "https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=960&h=640&fit=crop&q=80",
    features: ["Desconto de 50%", "Acesso a todas as atrações"],
    location: "Caldas Novas / Rio Quente",
    duration: "Dia inteiro",
    ageGroup: "60+ anos",
  },
  {
    id: "meia-entrada-estudante",
    tab: "meia-entrada",
    name: "Meia Entrada - Estudante",
    description: "50% de desconto mediante apresentação de carteirinha estudantil (DNE).",
    price: 50,
    originalPrice: 100,
    discount: 50,
    image: "https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=960&h=640&fit=crop&q=80",
    features: ["Desconto de 50%", "Válido para estudantes do Brasil"],
    location: "Caldas Novas / Rio Quente",
    duration: "Dia inteiro",
    ageGroup: "Estudantes",
  },
  {
    id: "meia-entrada-pcd",
    tab: "meia-entrada",
    name: "Ingresso Especial - PCD",
    description: "Acesso facilitado para pessoas com deficiência e direito a acompanhante conforme legislação.",
    price: 55,
    originalPrice: 110,
    discount: 50,
    image: "https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=960&h=640&fit=crop&q=80",
    features: ["Acesso prioritário", "Equipe de apoio"],
    location: "Caldas Novas / Rio Quente",
    duration: "Dia inteiro",
    ageGroup: "PCD",
  },
  {
    id: "meia-entrada-professor",
    tab: "meia-entrada",
    name: "Meia Entrada - Professor",
    description: "Tarifa com 50% de desconto em homenagem aos professores de todo o país.",
    price: 50,
    originalPrice: 100,
    discount: 50,
    image: "https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=960&h=640&fit=crop&q=80",
    features: ["50% OFF", "Acesso integral"],
    location: "Caldas Novas / Rio Quente",
    duration: "Dia inteiro",
    ageGroup: "Professores",
  },
];

export function formatIngressosPrice(price: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(price)
}