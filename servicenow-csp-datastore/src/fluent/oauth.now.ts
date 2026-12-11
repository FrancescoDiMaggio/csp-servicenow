import { Record } from '@servicenow/sdk/core'

/**
 * OAuth 2.0 client for the csp-backend-servicenow adapter (public client, authorization code + PKCE).
 *
 * Fixed client_id (put it in the adapter config as `client_id`):
 *   d30cd5232fc659a14f3da6a743610cb8
 *
 * Table `oauth_entity` is owned by the global scope. If the instance refuses to create it from this
 * application (cross-scope), create the same record by hand (System OAuth > Application Registry >
 * "Create an OAuth API endpoint for external clients") with exactly these values.
 * Field values mirror the instance's own public PKCE clients (e.g. "ServiceNow Arc").
 */
export const csp_adapter_oauth_client = Record({
    $id: Now.ID['oauth-client-csp-adapter'],
    table: 'oauth_entity',
    data: {
        name: 'CSP DataStore adapter (csp-backend-servicenow)',
        type: 'client',
        active: true,
        client_id: 'd30cd5232fc659a14f3da6a743610cb8',
        client_uuid: '75fb1cdf13b52e00b8e7e9c956c44c0c',
        // public client: no client secret, PKCE (S256) is mandatory
        public_client: true,
        use_pkce: true,
        code_challenge_method: 'S256',
        // authorization code grant (inbound) with refresh tokens
        inbound_grant_type: 'authz_code',
        default_grant_type: 'authorization_code',
        redirect_url: 'http://127.0.0.1:8765/callback',
        skip_authorize: false,
        access: 'public',
        token_format: 'opaque',
        sub_claim: 'user_name',
        scope_restriction_status: 'unrestricted',
        bind_token_to_session: false,
        restricted_binding: false,
        // lifetimes in seconds: access 30 min, refresh 100 days, auth code 60 s
        access_token_lifespan: 1800,
        refresh_token_lifespan: 8640000,
        auth_code_lifespan: 60,
        id_token_lifespan: 86400,
        comments: 'Loopback redirect for the local CSP adapter login. No client secret.',
    },
})
