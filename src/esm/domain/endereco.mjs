export class Endereco {
  constructor(rua, numero, bairro, cidade, estado, cep) {
    this.rua = rua;
    this.numero = numero;
    this.bairro = bairro;
    this.cidade = cidade;
    this.estado = estado;
    this.cep = cep;
    this.createdAt = new Date();
    this.updatedAt = new Date();
  }
}