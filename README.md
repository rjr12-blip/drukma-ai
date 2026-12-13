# drukma-ai
DRUKMA AI — Voice-first multilingual AI companion

## Cloudflare Worker

- Worker name: `drukma-ai-api`
- Source entry point: `src/index.js`
- Configuration: `wrangler.jsonc`
- Production branch: `main`

### Initial endpoints

- `GET /` — Returns DRUKMA service information.
- `GET /health` — Returns backend health information.

### Deployment workflow

The GitHub repository is connected to Cloudflare Workers Builds. Changes pushed to the production branch can trigger a build. The configured deployment command uploads a Worker version for inspection before production promotion.
