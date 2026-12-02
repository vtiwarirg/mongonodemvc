# Mongo Node MVC

A small Express REST API for registering and authenticating users and managing categorized bucket-list entries. It uses Passport Local for email/password authentication, short-lived JWT bearer tokens for API access, and rotating opaque refresh tokens for persistent sessions.

Passwords are hashed with Argon2id. Existing PBKDF2 hashes remain verifiable and are upgraded to Argon2id after a successful login.

## Technology stack

- Node.js and npm
- Express 4
- MongoDB and Mongoose 9
- Passport Local
- JSON Web Tokens

## Prerequisites

- Node.js 20.19 or later
- npm 10 or later
- MongoDB 6 or later, running locally or available through a connection string

## Installation

```powershell
npm install
Copy-Item .env.example .env
```

Set the placeholder values in `.env` before starting the application. Never commit `.env`.

## Environment configuration

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | No | Set to `production` to use the legacy `MONGOLAB_URI` fallback when `MONGODB_URI` is unset. |
| `PORT` | No | HTTP port. Defaults to `3000`. |
| `JWT_SECRET` | Yes | Strong random secret used to sign and verify JWTs. |
| `MONGODB_URI` | Development/production | MongoDB connection string. Falls back to local MongoDB only for convenience. |
| `MONGOLAB_URI` | Legacy production | Legacy fallback used in production when `MONGODB_URI` is unset. |

Generate a secret locally with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## API routes

| Method | Route | Authentication | Purpose |
| --- | --- | --- | --- |
| POST | `/user/register` | No | Register a user and return a JWT |
| POST | `/user/login` | No | Authenticate a user and return a JWT |
| POST | `/user/refresh` | Refresh token in JSON | Rotate a refresh token and issue a new access token |
| POST | `/user/logout` | Refresh token in JSON | Revoke the refresh-token session |
| GET | `/user/profile` | Bearer JWT | Return the authenticated user's profile |
| GET | `/bucketlist` | No | List bucket-list entries |
| POST | `/bucketlist` | No | Create a bucket-list entry |
| DELETE | `/bucketlist/:id` | No | Delete a bucket-list entry |

Register and login requests send JSON fields such as `email`, `password`, and `name`. They return `token` (a 15-minute access JWT), `refreshToken`, `tokenType`, and `expiresIn` in seconds. Send the access token using `Authorization: Bearer <token>`.

To keep a session active, send `POST /user/refresh` with `{ "refreshToken": "<current-refresh-token>" }`. The response contains a new access token and a replacement refresh token; discard the old refresh token after each successful refresh. Refresh tokens expire 30 days after login, are stored server-side only as hashes, and reuse of a rotated token revokes that session. Send the current refresh token to `POST /user/logout` to revoke the session.

## npm scripts

| Script | Description |
| --- | --- |
| `npm start` | Start the production-style server with Node.js |
| `npm run dev` | Start the server with Node.js watch mode for development |
| `npm run build` | Run syntax and automated test checks |
| `npm test` | Run the Node.js test suite |
| `npm run lint` | Check JavaScript syntax for application and script files |
| `npm run check` | Run lint, tests, and dependency audit |
| `npm run audit` | Run the npm security audit |

## Running locally

Start MongoDB, configure `.env`, and run:

```powershell
npm install
npm run dev
```

The API listens at `http://localhost:3000` by default.

## Production

Set `NODE_ENV=production`, `JWT_SECRET`, and `MONGODB_URI` in the production environment. Do not place secrets in source control or this README.

```powershell
npm ci
npm run build
npm start
```

Use a process manager or container platform to supervise Node.js and configure MongoDB networking, TLS, health checks, and restarts.

## Testing and troubleshooting

- Run `npm run check` before deployment.
- If MongoDB does not connect, verify `MONGODB_URI` and MongoDB network/firewall configuration.
- If login or profile requests fail, verify that `JWT_SECRET` is set consistently and that clients send `Authorization: Bearer <token>`.
- Use `npm audit --audit-level=moderate` to review dependency vulnerabilities.
