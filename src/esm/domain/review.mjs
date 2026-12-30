export class Review {
  constructor(productId, userId, rating, title, comment) {
    this.productId = productId;
    this.userId = userId;
    this.rating = rating;
    this.title = title;
    this.comment = comment;
    this.createdAt = new Date();
    this.updatedAt = new Date();
  }
}
