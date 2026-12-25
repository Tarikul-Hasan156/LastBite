export type Food = {
  real?: boolean;
  id: string;
  name: string;
  shop: string;
  area: string;
  category: string;
  price: number;
  original: number;
  quantity: number;
  limit: number;
  image: string;
  end: number;
  rating: string;
  allergens: string;
  storage: string;
  ingredients?: string;
  consumeWithin?: number;
  preparedAt?: string;
  pickupDate?: string;
  pickupStart?: string;
  pickupEnd?: string;
  edited?: boolean;
};
export const foods: Food[] = [
  {
    id: "butter-croissant",
    name: "The butter croissant box",
    shop: "Bread & Beyond",
    area: "Dhanmondi",
    category: "bakery",
    price: 120,
    original: 280,
    quantity: 6,
    limit: 2,
    image: "croissant",
    end: 20.5,
    rating: "4.9",
    allergens: "gluten, milk, eggs",
    storage: "room",
  },
  {
    id: "seasonal-vegetables",
    name: "A basket of seasonal greens",
    shop: "Shobuj Bazar",
    area: "Mohammadpur",
    category: "produce",
    price: 0,
    original: 180,
    quantity: 4,
    limit: 1,
    image: "vegetables",
    end: 21,
    rating: "4.8",
    allergens: "none",
    storage: "chilled",
  },
  {
    id: "chicken-rice",
    name: "Homestyle chicken rice bowl",
    shop: "Dupurer Rannaghor",
    area: "Dhanmondi",
    category: "cooked",
    price: 90,
    original: 220,
    quantity: 8,
    limit: 2,
    image: "rice",
    end: 19.5,
    rating: "4.7",
    allergens: "soy",
    storage: "hot",
  },
  {
    id: "sourdough",
    name: "Freshly baked sourdough",
    shop: "The Flour Room",
    area: "Lalmatia",
    category: "bakery",
    price: 150,
    original: 350,
    quantity: 3,
    limit: 2,
    image: "bread",
    end: 22,
    rating: "4.9",
    allergens: "gluten",
    storage: "room",
  },
  {
    id: "fruit-basket",
    name: "A little bag of sunshine",
    shop: "Foler Arot",
    area: "Mohammadpur",
    category: "produce",
    price: 70,
    original: 160,
    quantity: 5,
    limit: 2,
    image: "fruit",
    end: 21.5,
    rating: "4.6",
    allergens: "none",
    storage: "chilled",
  },
  {
    id: "cinnamon-roll",
    name: "Cinnamon rolls for two",
    shop: "North End Coffee",
    area: "Dhanmondi",
    category: "bakery",
    price: 100,
    original: 250,
    quantity: 4,
    limit: 2,
    image: "roll",
    end: 22,
    rating: "4.8",
    allergens: "gluten, milk, eggs",
    storage: "room",
  },
  {
    id: "iftar-box",
    name: "The evening snack box",
    shop: "Parar Ranna",
    area: "Lalmatia",
    category: "cooked",
    price: 0,
    original: 120,
    quantity: 5,
    limit: 1,
    image: "snack",
    end: 20,
    rating: "4.7",
    allergens: "gluten",
    storage: "hot",
  },
  {
    id: "pantry",
    name: "The pantry essentials pack",
    shop: "Parar Supershop",
    area: "Dhanmondi",
    category: "packaged",
    price: 180,
    original: 320,
    quantity: 7,
    limit: 2,
    image: "pantry",
    end: 22,
    rating: "4.8",
    allergens: "milk",
    storage: "room",
  },
];
export type Claim = {
  id: string;
  food: Food;
  quantity: number;
  code: string;
  status: "reserved" | "collected" | "cancelled";
  review?: number;
  date: string;
};
export type DemoUser = {
  name: string;
  role: "consumer" | "seller" | "admin";
  verified: boolean;
};
