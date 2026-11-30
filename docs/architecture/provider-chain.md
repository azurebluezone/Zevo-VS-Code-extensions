# Provider and request behavior

The extension calls the OpenAI-compatible inference server selected by the user in `zombiecoder.mission-barisal.serverUrl`. It does not contain an endpoint fallback chain or automatically select another host. The configured server may itself implement a provider chain; that behavior is outside the extension's control and should be documented by that server.

## Request handling

- An empty or invalid URL blocks requests and prompts the user to configure it.
- A connection or HTTP error is reported against the configured endpoint; the extension does not redirect to localhost, another provider, UDS, or Ollama.
- Chat streaming uses the configured server's HTTP(S) chat completion endpoint. SSE is a response format supported by the server, not an alternate endpoint.
- When tool calling produces an empty response, the extension may retry that same configured endpoint once without tools before reporting a diagnostic.
