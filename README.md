# English Subtitle Back-End

Este projeto é o back-end para o aplicativo English Subtitle, focado em fornecer funcionalidades para manipulação de legendas em inglês.

## Funcionalidades

- Upload e processamento de arquivos de legenda (.srt)
- Extração de frases e palavras-chave
- API RESTful para integração com front-end
- Autenticação de usuários
- Armazenamento de dados em banco de dados

## Tecnologias Utilizadas

- Node.js
- Express.js
- MongoDB (Mongoose)
- JWT para autenticação
- Multer para upload de arquivos

## Instalação

1. Clone o repositório:
  ```bash
  git clone https://github.com/seu-usuario/english-subtitle-back-end.git
  ```
2. Instale as dependências:
  ```bash
  npm install
  ```
3. Configure as variáveis de ambiente no arquivo `.env`:
  ```
  MONGODB_URI=seu_mongodb_uri
  JWT_SECRET=sua_chave_secreta
  PORT=3000
  ```
4. Inicie o servidor:
  ```bash
  npm start
  ```

## Uso

- Envie arquivos de legenda via endpoint `/api/subtitles/upload`
- Consulte frases e palavras via endpoints `/api/subtitles` e `/api/words`
- Autentique-se via `/api/auth/login` e `/api/auth/register`

## Estrutura de Pastas

```
english-subtitle-back-end/
├── controllers/
├── models/
├── routes/
├── middleware/
├── utils/
├── uploads/
├── app.js
└── README.md
```

## Contribuição

1. Fork este repositório
2. Crie uma branch (`git checkout -b feature/nova-feature`)
3. Faça commit das suas alterações (`git commit -am 'Adiciona nova feature'`)
4. Envie para o GitHub (`git push origin feature/nova-feature`)
5. Abra um Pull Request

## Licença

Este projeto está sob a licença MIT.
