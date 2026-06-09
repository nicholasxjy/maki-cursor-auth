# maki-cursor-auth

Cursor OAuth provider for [maki](https://github.com/tontinton/maki).

This provider lets maki authenticate with Cursor, discover Cursor models, and route OpenAI-compatible chat completion requests through a local proxy that talks to Cursor's agent API.

## Features

- Browser-based Cursor OAuth login
- Automatic access-token refresh
- Token storage under `~/.config/maki/auth/cursor.json`
- Local OpenAI-compatible proxy for `POST /v1/chat/completions`
- Cursor model listing from `src/cursor_proxy/cursor-models-raw.json`
- Supports streaming, non-streaming, and tool-call flows handled by the proxy runtime

## Requirements

- Python 3.8+
- Node.js 18+
- maki CLI installed and configured
- A valid Cursor account

No `npm install` step is required; the proxy runtime uses Node.js built-ins and bundled source files.

## Installation

From this repository:

```bash
mkdir -p ~/.config/maki/providers
cp ./src/cursor ~/.config/maki/providers/cursor
cp -R ./src/cursor_proxy ~/.config/maki/providers/cursor_proxy
chmod +x ~/.config/maki/providers/cursor
```

The installed layout should be:

```text
~/.config/maki/providers/
├── cursor
└── cursor_proxy/
    ├── server.mjs
    ├── cursor_proxy.mjs
    ├── h2_bridge.mjs
    └── cursor-models-raw.json
```

## Login

```bash
maki auth login cursor
```

The provider opens a Cursor login URL in your browser and waits for authorization. After success, tokens are saved to:

```text
~/.config/maki/auth/cursor.json
```

The token file is written with mode `0600`.

## Usage

Run maki with a Cursor model:

```bash
maki -m cursor/composer-2
```

You can list available provider models through maki if your maki version supports model listing. The provider maps model tiers automatically:

- `weak`: model IDs containing `haiku`, `flash`, `mini`, or `nano`
- `strong`: model IDs containing `opus`, `gpt-5`, `gpt-4`, `max`, `high`, or `composer-2`
- `medium`: all other models

## Provider commands

The provider executable supports the standard maki dynamic-provider commands:

```bash
~/.config/maki/providers/cursor info
~/.config/maki/providers/cursor models
~/.config/maki/providers/cursor resolve
~/.config/maki/providers/cursor refresh
~/.config/maki/providers/cursor login
~/.config/maki/providers/cursor logout
```

### `info`

Prints provider metadata:

```json
{"display_name":"Cursor","base":"openai","has_auth":true}
```

### `models`

Prints model definitions derived from `cursor-models-raw.json`, including:

- `id`
- `tier`
- `context_window`
- `max_output_tokens`

### `resolve`

Validates or refreshes the Cursor token, starts the local proxy if needed, and prints OpenAI-compatible connection details:

```json
{
  "base_url": "http://127.0.0.1:<port>/v1",
  "headers": {
    "authorization": "Bearer cursor-proxy"
  }
}
```

The local proxy listens on `127.0.0.1` with a random available port. Its process ID and port are cached at:

```text
~/.config/maki/auth/cursor-proxy.json
```

### `refresh`

Refreshes the stored Cursor token and then resolves the provider.

### `login`

Starts Cursor OAuth login and saves tokens.

### `logout`

Deletes `~/.config/maki/auth/cursor.json`.

## Local proxy

When `resolve` is called, the provider starts:

```bash
node ~/.config/maki/providers/cursor_proxy/server.mjs
```

The Python provider passes the token file path through:

```text
MAKI_CURSOR_TOKEN_FILE=~/.config/maki/auth/cursor.json
```

The proxy exposes:

- `GET /v1/models`
- `POST /v1/chat/completions`

`/v1/chat/completions` translates OpenAI-compatible requests into Cursor's internal agent protocol.

## Debugging

Enable proxy debug logging with:

```bash
PI_CURSOR_PROVIDER_DEBUG=1 maki -m cursor/composer-2
```

Optionally set a custom debug log path:

```bash
PI_CURSOR_PROVIDER_DEBUG=1 \
PI_CURSOR_PROVIDER_DEBUG_FILE=/tmp/cursor-provider-debug.log \
maki -m cursor/composer-2
```

If no custom file is set, the proxy writes debug output to a file under the system temp directory.

## Troubleshooting

### `not authenticated, run: maki auth login cursor`

Run:

```bash
maki auth login cursor
```

### `Cursor proxy failed to start` or `Cursor proxy startup timed out`

Check that:

- Node.js 18+ is installed and available as `node`
- `~/.config/maki/providers/cursor_proxy/server.mjs` exists
- The whole `src/cursor_proxy` directory was copied during installation

### `token refresh failed`

Your Cursor refresh token may be expired or revoked. Login again:

```bash
maki auth logout cursor
maki auth login cursor
```

If your maki version does not support `auth logout`, remove the token file manually:

```bash
rm ~/.config/maki/auth/cursor.json
```

## Development

Edit source files in `src/`, then reinstall:

```bash
cp ./src/cursor ~/.config/maki/providers/cursor
cp -R ./src/cursor_proxy ~/.config/maki/providers/cursor_proxy
chmod +x ~/.config/maki/providers/cursor
```

## License

See [LICENSE](LICENSE).
