import { Endereco } from "./endereco.mjs";

export class User {
  constructor(
    username,
    email,
    name,
    avatar,
    rua,
    numero,
    bairro,
    cidade,
    estado,
    cep,
  ) {
    this.username = username;
    this.email = email;
    this.name = name;
    this.avatar = avatar;
    this.createdAt = new Date();
    this.updatedAt = new Date();
    this.roles = ["user"];
    this.tags = [];
    this.ativo = true;
    this.verified = false;
    this.endereco = new Endereco(rua, numero, bairro, cidade, estado, cep);
  }
}
