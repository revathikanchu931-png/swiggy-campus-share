# Swiggy MCP integration

The application depends on `SwiggyMcpClient` in `packages/mcp`, not on a Swiggy endpoint. The typed tool contract covers restaurant search, menu fetch, cart build, fee estimate, order placement, order status, cancellation, and serviceability. Both client input and response values are validated with Zod.

## Local mock

`SWIGGY_MCP_MODE=mock` (default) selects `MockSwiggyMcpClient`. It returns deterministic menu and restaurant data, supports idempotent placement, and accepts an injectable operation failure for timeout, out-of-stock, price change, and restaurant closed scenarios.

## Real transport swap-in

`SWIGGY_MCP_MODE=real` selects the JSON-RPC `tools/call` transport. Configure:

- `SWIGGY_MCP_ENDPOINT`: the MCP server URL provided by the Swiggy integration owner.
- `SWIGGY_MCP_TOOL_SEARCH_RESTAURANTS`, `SWIGGY_MCP_TOOL_GET_MENU`, `SWIGGY_MCP_TOOL_BUILD_CART`, `SWIGGY_MCP_TOOL_ESTIMATE_FEES`, `SWIGGY_MCP_TOOL_PLACE_ORDER`, `SWIGGY_MCP_TOOL_GET_ORDER_STATUS`, `SWIGGY_MCP_TOOL_CANCEL_ORDER`, `SWIGGY_MCP_TOOL_GET_SERVICEABILITY`: exact tool names from that server.
- Optional bearer token and timeout from deployment configuration.

No production endpoint, authentication method, or remote tool name is assumed here. The contract test suite should run against a future implementation unchanged. Read-only calls have bounded retry with jitter; order placement and cancellation are not retried automatically. A circuit breaker blocks calls after repeated failures. Integration errors are typed in `McpError` and logged with operation and duration, without logging credentials or order payloads.
