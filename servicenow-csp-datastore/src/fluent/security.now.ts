import { Acl, Role } from '@servicenow/sdk/core'

export const csp_reader = Role({
    name: 'x_snc_csp_store.reader',
    description: 'Read access to CSP DataStore via the REST API',
})

export const csp_writer = Role({
    name: 'x_snc_csp_store.writer',
    description: 'Publish and update crafts in CSP DataStore',
    containsRoles: [csp_reader],
})

export const csp_admin = Role({
    name: 'x_snc_csp_store.admin',
    description: 'Administer CSP DataStore',
    containsRoles: [csp_writer],
})

// Direct table access is admin only. The Scripted REST API runs privileged logic
// and enforces per-store membership (member table) itself.

Acl({
    $id: Now.ID['acl-store-read'],
    type: 'record',
    table: 'x_snc_csp_store_store',
    operation: 'read',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-store-write'],
    type: 'record',
    table: 'x_snc_csp_store_store',
    operation: 'write',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-store-create'],
    type: 'record',
    table: 'x_snc_csp_store_store',
    operation: 'create',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-store-delete'],
    type: 'record',
    table: 'x_snc_csp_store_store',
    operation: 'delete',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-member-read'],
    type: 'record',
    table: 'x_snc_csp_store_member',
    operation: 'read',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-member-write'],
    type: 'record',
    table: 'x_snc_csp_store_member',
    operation: 'write',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-member-create'],
    type: 'record',
    table: 'x_snc_csp_store_member',
    operation: 'create',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-member-delete'],
    type: 'record',
    table: 'x_snc_csp_store_member',
    operation: 'delete',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-craft-read'],
    type: 'record',
    table: 'x_snc_csp_store_craft',
    operation: 'read',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-craft-write'],
    type: 'record',
    table: 'x_snc_csp_store_craft',
    operation: 'write',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-craft-create'],
    type: 'record',
    table: 'x_snc_csp_store_craft',
    operation: 'create',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-craft-delete'],
    type: 'record',
    table: 'x_snc_csp_store_craft',
    operation: 'delete',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-index-ver-read'],
    type: 'record',
    table: 'x_snc_csp_store_index_ver',
    operation: 'read',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-index-ver-write'],
    type: 'record',
    table: 'x_snc_csp_store_index_ver',
    operation: 'write',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-index-ver-create'],
    type: 'record',
    table: 'x_snc_csp_store_index_ver',
    operation: 'create',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-index-ver-delete'],
    type: 'record',
    table: 'x_snc_csp_store_index_ver',
    operation: 'delete',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-revision-read'],
    type: 'record',
    table: 'x_snc_csp_store_revision',
    operation: 'read',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-revision-write'],
    type: 'record',
    table: 'x_snc_csp_store_revision',
    operation: 'write',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-revision-create'],
    type: 'record',
    table: 'x_snc_csp_store_revision',
    operation: 'create',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-revision-delete'],
    type: 'record',
    table: 'x_snc_csp_store_revision',
    operation: 'delete',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-asset-read'],
    type: 'record',
    table: 'x_snc_csp_store_asset',
    operation: 'read',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-asset-write'],
    type: 'record',
    table: 'x_snc_csp_store_asset',
    operation: 'write',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-asset-create'],
    type: 'record',
    table: 'x_snc_csp_store_asset',
    operation: 'create',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-asset-delete'],
    type: 'record',
    table: 'x_snc_csp_store_asset',
    operation: 'delete',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-upload-read'],
    type: 'record',
    table: 'x_snc_csp_store_upload',
    operation: 'read',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-upload-write'],
    type: 'record',
    table: 'x_snc_csp_store_upload',
    operation: 'write',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-upload-create'],
    type: 'record',
    table: 'x_snc_csp_store_upload',
    operation: 'create',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-upload-delete'],
    type: 'record',
    table: 'x_snc_csp_store_upload',
    operation: 'delete',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-usage-read'],
    type: 'record',
    table: 'x_snc_csp_store_usage',
    operation: 'read',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-usage-write'],
    type: 'record',
    table: 'x_snc_csp_store_usage',
    operation: 'write',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-usage-create'],
    type: 'record',
    table: 'x_snc_csp_store_usage',
    operation: 'create',
    roles: [csp_admin],
})

Acl({
    $id: Now.ID['acl-usage-delete'],
    type: 'record',
    table: 'x_snc_csp_store_usage',
    operation: 'delete',
    roles: [csp_admin],
})

export const csp_rest_acl = Acl({
    $id: Now.ID['acl-csp-rest-execute'],
    type: 'rest_endpoint',
    name: 'csp',
    operation: 'execute',
    roles: [csp_reader],
})
