import {
    Table,
    StringColumn,
    IntegerColumn,
    BooleanColumn,
    ReferenceColumn,
    DateTimeColumn,
    MultiLineTextColumn,
} from '@servicenow/sdk/core'

// Content tables: audit is disabled everywhere (risk R11). Raw bytes of CRAFT.md,
// manifests and assets live in sys_attachment, never in text fields (risk R2).
// Timestamps are ISO strings with milliseconds (risk R10).

export const x_snc_csp_store_store = Table({
    name: 'x_snc_csp_store_store',
    label: 'CSP Store',
    display: 'path',
    audit: false,
    index: [{ name: 'csp_store_path_idx', unique: true, element: ['path'] }],
    schema: {
        path: StringColumn({ label: 'Path', mandatory: true, maxLength: 255 }),
        name: StringColumn({ label: 'Name', maxLength: 255 }),
        description: StringColumn({ label: 'Description', maxLength: 4000 }),
        guidelines: MultiLineTextColumn({ label: 'Guidelines', maxLength: 65000 }),
        tags: StringColumn({ label: 'Tags (JSON array)', maxLength: 4000 }),
        curator_json: StringColumn({ label: 'Curator (JSON)', maxLength: 4000 }),
        audience: StringColumn({
            label: 'Audience',
            maxLength: 20,
            choices: {
                personal: { label: 'Personal' },
                shared: { label: 'Shared' },
                organization: { label: 'Organization' },
            },
        }),
        metadata_json: MultiLineTextColumn({ label: 'Metadata (JSON)', maxLength: 65000 }),
        metadata_digest: StringColumn({ label: 'Metadata digest', maxLength: 80 }),
        updated_at: StringColumn({ label: 'Updated at (ISO ms)', maxLength: 40 }),
        owner: ReferenceColumn({ label: 'Owner', referenceTable: 'sys_user' }),
    },
})

export const x_snc_csp_store_member = Table({
    name: 'x_snc_csp_store_member',
    label: 'CSP Store Member',
    audit: false,
    index: [{ name: 'csp_member_uniq_idx', unique: true, element: ['store', 'user', 'group'] }],
    schema: {
        store: ReferenceColumn({
            label: 'Store',
            referenceTable: 'x_snc_csp_store_store',
            mandatory: true,
            cascadeRule: 'delete',
        }),
        user: ReferenceColumn({ label: 'User', referenceTable: 'sys_user' }),
        group: ReferenceColumn({ label: 'Group', referenceTable: 'sys_user_group' }),
        level: StringColumn({
            label: 'Level',
            maxLength: 10,
            choices: {
                read: { label: 'Read' },
                write: { label: 'Write' },
                admin: { label: 'Admin' },
            },
        }),
    },
})

export const x_snc_csp_store_craft = Table({
    name: 'x_snc_csp_store_craft',
    label: 'CSP Craft',
    display: 'craft_id',
    audit: false,
    index: [{ name: 'csp_craft_uniq_idx', unique: true, element: ['store', 'craft_id'] }],
    schema: {
        store: ReferenceColumn({
            label: 'Store',
            referenceTable: 'x_snc_csp_store_store',
            mandatory: true,
        }),
        craft_id: StringColumn({ label: 'Craft ID', mandatory: true, maxLength: 64 }),
        name: StringColumn({ label: 'Name', maxLength: 255 }),
        sort_key: StringColumn({ label: 'Sort key', maxLength: 512 }),
        current_index_seq: IntegerColumn({ label: 'Current index seq' }),
        index_json: MultiLineTextColumn({ label: 'Index (JSON)', maxLength: 1000000 }),
        index_digest: StringColumn({ label: 'Index digest', maxLength: 80 }),
        updated_at: StringColumn({ label: 'Updated at (ISO ms)', maxLength: 40 }),
        deprecated: BooleanColumn({ label: 'Deprecated', default: false }),
        deleted: BooleanColumn({ label: 'Deleted', default: false }),
    },
})

// The unique index (craft, seq) is the CAS commit point (risk R5).
export const x_snc_csp_store_index_ver = Table({
    name: 'x_snc_csp_store_index_ver',
    label: 'CSP Index Version',
    audit: false,
    index: [{ name: 'csp_indexver_uniq_idx', unique: true, element: ['craft', 'seq'] }],
    schema: {
        craft: ReferenceColumn({
            label: 'Craft',
            referenceTable: 'x_snc_csp_store_craft',
            mandatory: true,
            cascadeRule: 'delete',
        }),
        seq: IntegerColumn({ label: 'Sequence', mandatory: true }),
        index_json: MultiLineTextColumn({ label: 'Index (JSON)', maxLength: 1000000 }),
        index_digest: StringColumn({ label: 'Index digest', maxLength: 80 }),
        updated_at: StringColumn({ label: 'Updated at (ISO ms)', maxLength: 40 }),
    },
})

export const x_snc_csp_store_revision = Table({
    name: 'x_snc_csp_store_revision',
    label: 'CSP Revision',
    display: 'digest',
    audit: false,
    index: [{ name: 'csp_revision_uniq_idx', unique: true, element: ['craft', 'digest'] }],
    schema: {
        craft: ReferenceColumn({
            label: 'Craft',
            referenceTable: 'x_snc_csp_store_craft',
            mandatory: true,
            cascadeRule: 'delete',
        }),
        digest: StringColumn({ label: 'Digest', mandatory: true, maxLength: 80 }),
        published_at: StringColumn({ label: 'Published at (ISO ms)', maxLength: 40 }),
        published_by: StringColumn({ label: 'Published by', maxLength: 255 }),
        source: StringColumn({ label: 'Source', maxLength: 1024 }),
        revoked: BooleanColumn({ label: 'Revoked', default: false }),
        deleted: BooleanColumn({ label: 'Deleted', default: false }),
        craft_name: StringColumn({ label: 'Craft name', maxLength: 255 }),
        craft_description: StringColumn({ label: 'Craft description', maxLength: 4000 }),
        frontmatter_json: MultiLineTextColumn({ label: 'Frontmatter (JSON)', maxLength: 65000 }),
        manifest_size: IntegerColumn({ label: 'Manifest size' }),
    },
})

// 1024-char paths are not safely indexable, so uniqueness uses (revision, path_hash).
export const x_snc_csp_store_asset = Table({
    name: 'x_snc_csp_store_asset',
    label: 'CSP Asset',
    display: 'path',
    audit: false,
    index: [{ name: 'csp_asset_uniq_idx', unique: true, element: ['revision', 'path_hash'] }],
    schema: {
        revision: ReferenceColumn({
            label: 'Revision',
            referenceTable: 'x_snc_csp_store_revision',
            mandatory: true,
            cascadeRule: 'delete',
        }),
        path: StringColumn({ label: 'Path', mandatory: true, maxLength: 1024 }),
        path_hash: StringColumn({ label: 'Path hash (sha256 hex)', mandatory: true, maxLength: 64 }),
        sha256: StringColumn({ label: 'SHA-256', maxLength: 80 }),
        size: IntegerColumn({ label: 'Size' }),
        media_type: StringColumn({ label: 'Media type', maxLength: 255 }),
        executable: BooleanColumn({ label: 'Executable', default: false }),
    },
})

export const x_snc_csp_store_upload = Table({
    name: 'x_snc_csp_store_upload',
    label: 'CSP Upload Session',
    display: 'session_id',
    audit: false,
    index: [{ name: 'csp_upload_session_idx', unique: true, element: ['session_id'] }],
    schema: {
        session_id: StringColumn({ label: 'Session ID', mandatory: true, maxLength: 64 }),
        owner: ReferenceColumn({ label: 'Owner', referenceTable: 'sys_user' }),
        expires_at: DateTimeColumn({ label: 'Expires at' }),
        state: StringColumn({ label: 'State', maxLength: 20 }),
        sha256: StringColumn({ label: 'SHA-256', maxLength: 80 }),
        size: IntegerColumn({ label: 'Size' }),
        meta_json: MultiLineTextColumn({ label: 'Metadata (JSON)', maxLength: 65000 }),
    },
})

// Usage log: one row per (user, craft, digest) read of CRAFT.md through /revisions/files.
export const x_snc_csp_store_usage = Table({
    name: 'x_snc_csp_store_usage',
    label: 'CSP Craft Usage',
    audit: false,
    index: [{ name: 'csp_usage_uniq_idx', unique: true, element: ['user', 'craft', 'digest'] }],
    schema: {
        user: ReferenceColumn({ label: 'User', referenceTable: 'sys_user', mandatory: true }),
        craft: ReferenceColumn({
            label: 'Craft',
            referenceTable: 'x_snc_csp_store_craft',
            mandatory: true,
            cascadeRule: 'delete',
        }),
        store: ReferenceColumn({ label: 'Store', referenceTable: 'x_snc_csp_store_store' }),
        digest: StringColumn({ label: 'Digest', mandatory: true, maxLength: 80 }),
        use_count: IntegerColumn({ label: 'Use count', default: 0 }),
        first_used: DateTimeColumn({ label: 'First used' }),
        last_used: DateTimeColumn({ label: 'Last used' }),
    },
})
