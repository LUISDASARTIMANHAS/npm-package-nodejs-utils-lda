import { Category } from "./category.mjs";

export class Product {
  constructor(
    name,
    description,
    price,
    category
  ) {
    this.name = name;
    this.description = description;
    this.price = price;
    this.category = new Category(category.name, category.description);
  }
}