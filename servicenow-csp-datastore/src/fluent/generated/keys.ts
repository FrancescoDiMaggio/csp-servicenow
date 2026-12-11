import '@servicenow/sdk/global'

declare global {
    namespace Now {
        namespace Internal {
            interface Keys extends KeysRegistry {
                explicit: {
                    'acl-asset-create': {
                        table: 'sys_security_acl'
                        id: '55007471319d4f8996fbe99f5a3be526'
                    }
                    'acl-asset-delete': {
                        table: 'sys_security_acl'
                        id: '0e0e64932e994953b99d5473e8a649dc'
                    }
                    'acl-asset-read': {
                        table: 'sys_security_acl'
                        id: '20bd86a0eaf6461b89d7f7449ce524e2'
                    }
                    'acl-asset-write': {
                        table: 'sys_security_acl'
                        id: '718f46a4fce84884a64cf73f67793e8e'
                    }
                    'acl-craft-create': {
                        table: 'sys_security_acl'
                        id: '652c580740154df7a00cfdbd5ac836d4'
                    }
                    'acl-craft-delete': {
                        table: 'sys_security_acl'
                        id: '95605e63e00445ec90a01e875969e7ca'
                    }
                    'acl-craft-read': {
                        table: 'sys_security_acl'
                        id: '1f9c21efc55f4a5dad74703d94fbb483'
                    }
                    'acl-craft-write': {
                        table: 'sys_security_acl'
                        id: 'a977d601517f4e85a26dcd0d8c416bcb'
                    }
                    'acl-csp-rest-execute': {
                        table: 'sys_security_acl'
                        id: '50130989c2d140c0a8e4d38ff7a35705'
                    }
                    'acl-index-ver-create': {
                        table: 'sys_security_acl'
                        id: '03877bd5d61c450f888735940bdb2659'
                    }
                    'acl-index-ver-delete': {
                        table: 'sys_security_acl'
                        id: '9360b724f9464d5c9b6dc39c91a065f4'
                    }
                    'acl-index-ver-read': {
                        table: 'sys_security_acl'
                        id: '6c81a0636e4f4b639193c18f5c463d06'
                    }
                    'acl-index-ver-write': {
                        table: 'sys_security_acl'
                        id: 'b65e5429b0854f08b9eac4581fb7c446'
                    }
                    'acl-member-create': {
                        table: 'sys_security_acl'
                        id: '7fe27e1b5da04728b8af5e6195c55525'
                    }
                    'acl-member-delete': {
                        table: 'sys_security_acl'
                        id: 'f212b85ab1114131ade8ed2099ac5f8c'
                    }
                    'acl-member-read': {
                        table: 'sys_security_acl'
                        id: '89b721b6ce764fea9b851f0f0d0f93f9'
                    }
                    'acl-member-write': {
                        table: 'sys_security_acl'
                        id: 'd0d65b59d8f340b4b8d61b0e5df14488'
                    }
                    'acl-revision-create': {
                        table: 'sys_security_acl'
                        id: 'd48c03a2c46e4c4aa53ed13bb10f1c89'
                    }
                    'acl-revision-delete': {
                        table: 'sys_security_acl'
                        id: '204516471b6346f1b2475aebc2ec95ac'
                    }
                    'acl-revision-read': {
                        table: 'sys_security_acl'
                        id: '70b9be58095647e6ac175d7b6605e928'
                    }
                    'acl-revision-write': {
                        table: 'sys_security_acl'
                        id: '159bdf7191bf460eb3ae4434ff9946d8'
                    }
                    'acl-store-create': {
                        table: 'sys_security_acl'
                        id: 'a1ef8e258b5745d781d39883c9a134d1'
                    }
                    'acl-store-delete': {
                        table: 'sys_security_acl'
                        id: '0e8cdea5c1a84f95b21a3006aa9a9d2f'
                    }
                    'acl-store-read': {
                        table: 'sys_security_acl'
                        id: 'a405b0bc323344e29aeb478c14a2f2db'
                    }
                    'acl-store-write': {
                        table: 'sys_security_acl'
                        id: 'cce7f5f0f06a41cdb861185b35b4b4b5'
                    }
                    'acl-upload-create': {
                        table: 'sys_security_acl'
                        id: 'd0a265bcfa194020b9fb24ccd7e7340c'
                    }
                    'acl-upload-delete': {
                        table: 'sys_security_acl'
                        id: 'c5518399c7ca45c9af3272daaf99d1b5'
                    }
                    'acl-upload-read': {
                        table: 'sys_security_acl'
                        id: '5f871275103842f8ab67916e0e7e3923'
                    }
                    'acl-upload-write': {
                        table: 'sys_security_acl'
                        id: '94469bcee1d04053a24eb3291c68e2ab'
                    }
                    'acl-usage-create': {
                        table: 'sys_security_acl'
                        id: 'af650420c6ba4ed9aa2cc42c7ad4cb40'
                    }
                    'acl-usage-delete': {
                        table: 'sys_security_acl'
                        id: '44adbded825f4c51b8bea2629d337862'
                    }
                    'acl-usage-read': {
                        table: 'sys_security_acl'
                        id: '288ae738100c46abb4fd3e660c006d43'
                    }
                    'acl-usage-write': {
                        table: 'sys_security_acl'
                        id: 'a84e58c6c5734ac8a9a313050ccf5483'
                    }
                    'aiux-acl|x-snc-csp-store-map-page|read|allow_if|x_snc_csp_store.reader': {
                        table: 'sys_security_acl'
                        id: 'ce2f35ff8274418f9fa18b1933034610'
                    }
                    'aiux-color-swatch|servicenow-csp-datastore': {
                        table: 'sys_aix_color_swatch'
                        id: '4f6af5117593ba90113e75b50c473922'
                    }
                    'aiux-experience-page-rel|x-snc-csp-store-home-page': {
                        table: 'sys_aix_experience_page_rel'
                        id: 'e11a4c5acc1c505f3dbe8a45c6fcced5'
                        deleted: true
                    }
                    'aiux-experience-page-rel|x-snc-csp-store-incidents-page': {
                        table: 'sys_aix_experience_page_rel'
                        id: '0f8df425a9c0dbb00c714a4a167e7b43'
                        deleted: true
                    }
                    'aiux-experience-page-rel|x-snc-csp-store-map-page': {
                        table: 'sys_aix_experience_page_rel'
                        id: '0626ef9ba471d9428e198a6cd2fd6c43'
                    }
                    'aiux-experience-prop|appHeadCss': {
                        table: 'sys_aix_experience_properties'
                        id: '140e6acaa6a114a1a5b8cc0f91136f49'
                    }
                    'aiux-experience-prop|appPlatform': {
                        table: 'sys_aix_experience_properties'
                        id: '4f706874934bbe2416ab51230c0b9cf3'
                    }
                    'aiux-experience-prop|appTailwindCss': {
                        table: 'sys_aix_experience_properties'
                        id: 'eebf5b6edae20563bacb6c684240158a'
                    }
                    'aiux-experience|servicenow-csp-datastore': {
                        table: 'sys_aix_experience'
                        id: 'cff6c18f778fd439e8369bcca1798d03'
                    }
                    'aiux-layout-widget|lifecycle': {
                        table: 'sys_aix_widget'
                        id: '4a7cfd4750af4018378d0bfe9e7009ae'
                    }
                    'aiux-page-widget|x-snc-csp-store-home-page': {
                        table: 'sys_aix_widget'
                        id: '84d2d2fe3ee67563d2978abeb3e6ca1d'
                        deleted: true
                    }
                    'aiux-page-widget|x-snc-csp-store-incidents-page': {
                        table: 'sys_aix_widget'
                        id: '9af1fa45fa8418414c574e447aeeba58'
                        deleted: true
                    }
                    'aiux-page-widget|x-snc-csp-store-map-page': {
                        table: 'sys_aix_widget'
                        id: '740c2a3fc7a21f1f260a0faf99671b52'
                    }
                    'aiux-page|x-snc-csp-store-home-page': {
                        table: 'sys_aix_page'
                        id: 'fd1fd27b72fa4d09ebe96c1056230ea0'
                        deleted: true
                    }
                    'aiux-page|x-snc-csp-store-incidents-page': {
                        table: 'sys_aix_page'
                        id: '9012c9beeeeaabe08399cf4d4263e7e3'
                        deleted: true
                    }
                    'aiux-page|x-snc-csp-store-map-page': {
                        table: 'sys_aix_page'
                        id: 'd874e9adaca0ef49464b191fe365fd36'
                    }
                    'aiux-project|x_snc_csp_store_servicenow_csp_datastore': {
                        table: 'sys_aix_project'
                        id: 'bac57f0852a4b79b54f6fe5b3547f075'
                    }
                    'aiux-theme|servicenow-csp-datastore': {
                        table: 'sys_aix_theme'
                        id: 'cd89d58e6d12323c59223d1b891b3640'
                    }
                    'aiux-widget|aiux-hello-world': {
                        table: 'sys_aix_widget'
                        id: '97a240c34e2f518a012dba0c1134c2b3'
                        deleted: true
                    }
                    bom_json: {
                        table: 'sys_module'
                        id: 'bd5362e48c8041549655f1f83343694c'
                    }
                    'job-cleanup': {
                        table: 'sysauto_script'
                        id: '3a68511dce884cb89d3535bf187abd59'
                    }
                    'oauth-client-csp-adapter': {
                        table: 'oauth_entity'
                        id: 'a3a69b3e330049908ea16fb2b7bbb9f6'
                    }
                    package_json: {
                        table: 'sys_module'
                        id: '07e07740cf2743ef87785e970e206233'
                    }
                    'prop-max-request-bytes': {
                        table: 'sys_properties'
                        id: '046e431d3d7e466988cbeeb8888b66c7'
                    }
                    'restapi-csp': {
                        table: 'sys_ws_definition'
                        id: '221b5409fed746fb88f717d112a3c08c'
                    }
                    'restapi-csp-crafts-commit': {
                        table: 'sys_ws_operation'
                        id: '6e0f96e2535248d8ba60441fcde2b1a4'
                    }
                    'restapi-csp-crafts-get': {
                        table: 'sys_ws_operation'
                        id: 'cc1ff9f7575a4456863f1d70b0e58092'
                    }
                    'restapi-csp-crafts-inspect': {
                        table: 'sys_ws_operation'
                        id: '2f763a0702a54fa9aaeb0fbd4f0dabdc'
                    }
                    'restapi-csp-crafts-list': {
                        table: 'sys_ws_operation'
                        id: '624bd29474b84c26861f168a8209bbd8'
                    }
                    'restapi-csp-graph': {
                        table: 'sys_ws_operation'
                        id: '82a315a4101e4dc5ab34a4c675f997e7'
                    }
                    'restapi-csp-limits': {
                        table: 'sys_ws_operation'
                        id: 'a2c98f82ad6144108ad9fb74ca1ab173'
                    }
                    'restapi-csp-revisions-file-chunk': {
                        table: 'sys_ws_operation'
                        id: 'ff033480645c4f338c8964a0ad8b0aaa'
                    }
                    'restapi-csp-revisions-files': {
                        table: 'sys_ws_operation'
                        id: 'b0bdd8f1e7ed43ed948fe51ee7cd7a2e'
                    }
                    'restapi-csp-stores-create': {
                        table: 'sys_ws_operation'
                        id: '3a6cf7cf71cf4dbcbca133d93908d47b'
                    }
                    'restapi-csp-stores-get': {
                        table: 'sys_ws_operation'
                        id: '6d76d14a56eb4734882b1347bbdd49fe'
                    }
                    'restapi-csp-stores-search': {
                        table: 'sys_ws_operation'
                        id: 'b582b089703f46cb85e8d614eaf171ae'
                    }
                    'restapi-csp-stores-update': {
                        table: 'sys_ws_operation'
                        id: 'e72962d8109b4ea79473205b21174b5f'
                    }
                    'restapi-csp-uploads-append': {
                        table: 'sys_ws_operation'
                        id: 'a9404fa2d52e4024b6b7ca8f075741db'
                    }
                    'restapi-csp-uploads-complete': {
                        table: 'sys_ws_operation'
                        id: '74f4d4c3718c4a40aba2b75afce69713'
                    }
                    'restapi-csp-uploads-create': {
                        table: 'sys_ws_operation'
                        id: 'b0290166b3ad46959710cd6195108043'
                    }
                    'restapi-csp-whoami': {
                        table: 'sys_ws_operation'
                        id: '7016d14fd74a4589a4c1c12accef9cb0'
                    }
                    src_server_access_js: {
                        table: 'sys_module'
                        id: 'd8d4fcdc742f425599b5db208226c3bb'
                    }
                    src_server_cleanup_js: {
                        table: 'sys_module'
                        id: '572b3da5b1434af7984469c502e19469'
                    }
                    src_server_commit_js: {
                        table: 'sys_module'
                        id: '6845c5151c3946fabca3194b3e78171c'
                    }
                    src_server_crafts_js: {
                        table: 'sys_module'
                        id: 'b1ea7057313d4777a449d906c1978025'
                    }
                    src_server_digest_js: {
                        table: 'sys_module'
                        id: 'ec60476ef6ed4332b040e53d634083a4'
                    }
                    src_server_errors_js: {
                        table: 'sys_module'
                        id: 'c33c88274a7643d8b9caf08e4a611724'
                    }
                    src_server_graph_js: {
                        table: 'sys_module'
                        id: '61b3bed73cb24701bfe173b2003b4e4a'
                    }
                    src_server_handlers_js: {
                        table: 'sys_module'
                        id: '46d62360eb864c3bad58753f534fd0a8'
                    }
                    src_server_inspect_js: {
                        table: 'sys_module'
                        id: '8bac2f2bf382405b8670ff5e9d78dc76'
                    }
                    src_server_stores_js: {
                        table: 'sys_module'
                        id: '599fd73e8352413bb1215365f777d0a1'
                    }
                    src_server_uploads_js: {
                        table: 'sys_module'
                        id: 'c3d51c60736c4db98b662127c73bd94b'
                    }
                    src_server_usage_js: {
                        table: 'sys_module'
                        id: 'e3604cdc9e1d492b8fb8f9d7d30cfcef'
                    }
                    src_server_util_js: {
                        table: 'sys_module'
                        id: '686a8ac4746d4c7489f1bd03f8b879e9'
                    }
                    'sys-analytics-app|servicenow-csp-datastore': {
                        table: 'sys_analytics_app'
                        id: '5d30f157e13539fec176094bc7c44b39'
                    }
                }
                composite: [
                    {
                        table: 'ua_table_licensing_config'
                        id: '0139ced5f0094eefb261313590d4f2e3'
                        key: {
                            name: 'x_snc_csp_store_usage'
                        }
                    },
                    {
                        table: 'sys_user_role'
                        id: '016ff3233a10487785bd888646d9ac2d'
                        key: {
                            name: 'x_snc_csp_store.reader'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '03fdbcd484dc49f3ad3e16c3dd22d92c'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '040dff3fe7e945f39e5958ae97f26db0'
                        key: {
                            sys_security_acl: '03877bd5d61c450f888735940bdb2659'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '04666aaeee3248068aa8e26d7ff0b2e4'
                        key: {
                            sys_security_acl: '9360b724f9464d5c9b6dc39c91a065f4'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '06604ddf9533442fa4e0460b7b544362'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '069b0e13cdcf4aa78cfbdbcf2a358320'
                        key: {
                            name: 'x_snc_csp_store_upload'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '06e51aa3a90248f3ba35bb19f5f5cc7c'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '0897720781de464fbfe6f19b51f9aa40'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'audience'
                            value: 'shared'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '097db331f54048c78a6b77dc67fd9313'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'path'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '0e5b6656809a43e7a3c186e5838b0cf6'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'last_used'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '0ec36e3c831248069831ede01713940a'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'updated_at'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '0ee4442c96774ef98709fb1428fea0e8'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'craft_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '0efd9d47479a4c0b8c00a1fa1f94b1fd'
                        key: {
                            sys_security_acl: 'a977d601517f4e85a26dcd0d8c416bcb'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '12e4512c942a4c91930b71f6e104eada'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '161699346cc04540a3de47e424348052'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'craft'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '161bb08e46ef4ebaa9326205031025c9'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'frontmatter_json'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '17c87cd3a7714a6dafbb2f17937c7189'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '18ba8d54331b496fbef4b8ddb5a42a07'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '19f920e4067f4e6b90557eb501ab9d85'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'user'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '1ad8d817a6984b7790a0d6c4801e48e4'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'index_json'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '1c6e5fe2872f4a5ea2856b0bbb724098'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'session_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '1cec43eecae845669cdee89b871b5bb3'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '1df1b5c90cd64acea85859e3c4699bf1'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'level'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '26255ec4668b454cba99d45cc718f4c6'
                        key: {
                            sys_security_acl: 'a1ef8e258b5745d781d39883c9a134d1'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '265f6a78fda64d57b7785cb713271b76'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'size'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '269e95f8f14a4d65a29958bfdfc18b31'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'metadata_digest'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '26b27fd136954ca3b2a2704d1c4043b1'
                        key: {
                            sys_security_acl: 'ce2f35ff8274418f9fa18b1933034610'
                            sys_user_role: {
                                id: '016ff3233a10487785bd888646d9ac2d'
                                key: {
                                    name: 'x_snc_csp_store.reader'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '28058ef0e53a4e9796151327daf55c5c'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'executable'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '2971e7dd32bb427488ba8bd2edbc0375'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'revision'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '2993dbcb317146a3adcdcdf73e056b20'
                        key: {
                            sys_security_acl: '159bdf7191bf460eb3ae4434ff9946d8'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '29c5b82b27294386b790e9adf2e44d66'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'curator_json'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2ac411f70a54432dac324c93a06f385d'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'last_used'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '2afb5728fdd943a98d633ae14934d6aa'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'metadata_json'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2b3ff9a87b214504a5c603ec416dc003'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'store'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2bcbae55c91b447fb9dfc40ec7bc4c36'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'size'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '303bf2b283744130a2f790973a830f9a'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'description'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3048590ae3f84f08816a59983b553f7a'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'session_id'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '30c2c92f0c6d401787975bc1432c4c7f'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'level'
                            value: 'admin'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '331082743ea04e519eaef4f16fb99762'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'published_by'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '35539e17ba334e369f0e3dd17623a6bf'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'audience'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '356b71f4be5947dbabb1842dae76dc2f'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'updated_at'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '3676aeddaa7d4c8d874f12317f4039ae'
                        key: {
                            name: 'x_snc_csp_store_craft'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '36d4f816fa9d4372bf797bee48eaf950'
                        key: {
                            name: 'x_snc_csp_store_upload'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '378241ee6ba44f98b86b155e8f6e7f18'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'sha256'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '384b4c2c975747d8ad2a920297250118'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'sha256'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '398bed40d42642faa5c95ff0c0929499'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'index_json'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3a3daec47e2b40b1bc9bfe8b85d73639'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'sort_key'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '3cfb422ab1a44fa582fa279f2e708403'
                        key: {
                            sys_security_acl: '89b721b6ce764fea9b851f0f0d0f93f9'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '3e01f9a292214c1d97f0c4953d1caf77'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'description'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '422fc87a8da44b809007e6123b06c750'
                        key: {
                            name: 'x_snc_csp_store_member'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: '42d4a908b3224a2389ad60f4ef5d21b1'
                        key: {
                            logical_table_name: 'x_snc_csp_store_upload'
                            col_name_string: 'session_id'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '42d6501002fc43a9907b116a83e0b8f9'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'digest'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '454edc48b81a4487953e522332a0041c'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'digest'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '459959f3e7374fdc839ae643ca453d9b'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'source'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '45debdd6f02b4dd1bcd7a49ae5a0d106'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'index_digest'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '4657677165414745949ecac91a599fc4'
                        key: {
                            sys_security_acl: '0e8cdea5c1a84f95b21a3006aa9a9d2f'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '477e18c6c50646cba3d0c9a96260dbbd'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'expires_at'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '477e34fbedd34eb986c721694f3b7ba2'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'size'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '4828b4c26510431bad0dfc51b008fec0'
                        key: {
                            sys_security_acl: 'a405b0bc323344e29aeb478c14a2f2db'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '4874c70136e54c94a82633cffc26b557'
                        key: {
                            sys_security_acl: 'af650420c6ba4ed9aa2cc42c7ad4cb40'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '490c0a1a1fe84f5782e9f96eaf4d2f0d'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '4912ffeb245b4a889d6405132f7b64fe'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'owner'
                            language: 'en'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '49240e22179045dd9cdf1b74d57630b8'
                        key: {
                            name: 'x_snc_csp_store_asset'
                        }
                    },
                    {
                        table: 'sys_user_role'
                        id: '499736fbd26a44ba93b657d8b1897e03'
                        key: {
                            name: 'x_snc_csp_store.admin'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '4c01b572b92745fa9ed112378fd36d2d'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '4d30f5571ef94f92a0a258398cb50922'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'level'
                            value: 'read'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '50da47c58660490db8563a0682f3b213'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'index_json'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: '5244c9ac71854d72aa7940348c541c80'
                        key: {
                            logical_table_name: 'x_snc_csp_store_usage'
                            col_name_string: 'user,craft,digest'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '54112fdf31844a2aae4e577111b371e3'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'deleted'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '54d99ac0c4214174bebfde92f6f9604d'
                        key: {
                            sys_security_acl: 'f212b85ab1114131ade8ed2099ac5f8c'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '58edc7b4149a4bb6b704e34b65e01517'
                        key: {
                            sys_security_acl: '95605e63e00445ec90a01e875969e7ca'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '59173818d7cf4abb850b7f9c1b000401'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'sha256'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '591c819e0b714e97be06739154331cd9'
                        key: {
                            sys_security_acl: '7fe27e1b5da04728b8af5e6195c55525'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '59ac7f7bb86d48e3a2645aa1e4012d06'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '5a6ddeeb72ad4c7daa5340417c545c5f'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'user'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '5e1e77120c594ea59c0fe06b65dd431b'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'sha256'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6140c2cb761a417795ac8ca2835c76f2'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'first_used'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '63d4f950d5d041eeba12eac38150c20d'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'updated_at'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '650569cb837f4451b64fe5272c6137a7'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'manifest_size'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '66fb842ae0d74066921f0c0366a410aa'
                        key: {
                            sys_security_acl: '20bd86a0eaf6461b89d7f7449ce524e2'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '677fa9d2e72940fca689d4bb6d478765'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'meta_json'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6c9cdc4d04274c0c8c5b2e26e5ebd75f'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'deprecated'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6d15f36cecec4854aad421fb723f9127'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'level'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '6df1027b2bda41aaab00b074e1a64455'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'first_used'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '6ffe23d92370489d95eb8c602cc99527'
                        key: {
                            name: 'x_snc_csp_store_member'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '702bbd7f4f5941bbb84c79e71c2a165d'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'media_type'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '72192364433949d289bf8ffc2d265cbe'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'group'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '723693faebe54cb79e01fefddc76e489'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'use_count'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '748faf6616cb432e877185d5e99636f2'
                        key: {
                            sys_security_acl: '55007471319d4f8996fbe99f5a3be526'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '77e49362e0f8497c81964d64ee14c90f'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'audience'
                            value: 'organization'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '7967291fc4b94511ab5f2b8f0adddc26'
                        key: {
                            sys_security_acl: '44adbded825f4c51b8bea2629d337862'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '7a514806e15542c290d42006281c7931'
                        key: {
                            sys_security_acl: 'cce7f5f0f06a41cdb861185b35b4b4b5'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '7a7a1b14f5ce43d3bc01b3f4ec8823a5'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'guidelines'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '7a91465d146c46bcae5ae8aedb538cc0'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'owner'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '7be7d09f7887407ba7e95c1442fe34ba'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'path'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '7c7a9109d8c64cd99f1269229cf436bb'
                        key: {
                            sys_security_acl: 'd0d65b59d8f340b4b8d61b0e5df14488'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '7df128fb1bbf4f2790404de8d6cb6efd'
                        key: {
                            sys_security_acl: '718f46a4fce84884a64cf73f67793e8e'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '7e095f38e3d7444997cff3f8031e077d'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'published_at'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '7e130d86b24a473bb8b66ba037c01445'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'digest'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '82a7d594434d404eb303dc8bef6ac725'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'index_digest'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '82e0f4e9e14847b8af507e25ff1231ab'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'revoked'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '835b5d9860de4d44b7f5b43944fb9a06'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'sort_key'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: '83c1a9faf8374540ad6eff2c5c142072'
                        key: {
                            logical_table_name: 'x_snc_csp_store_craft'
                            col_name_string: 'store,craft_id'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '849762aa3b8b4fb287d7bd45ee17f857'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '86737f2325e54266b126da532358becd'
                        key: {
                            name: 'x_snc_csp_store_revision'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '86dc5263b9f54fb1bc3ba55992b99b6e'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'source'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '877c84c657894132b1f44a8e9445da2c'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'index_digest'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8913819f877547afad055107620f0af1'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'media_type'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '893a581a66b74520a14e1f69c8850741'
                        key: {
                            name: 'x_snc_csp_store_asset'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '897db1ec0ba345be90ba4b6afda35cb0'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'tags'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8a215fb62e6e48c1b67c7d0098fef3ce'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'executable'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '8a2f8d92a9724c84abbd279935b08ce8'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'name'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '8a7dc293cde44a41badce5cc591bbe33'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'updated_at'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '8b4ce9a4e0c346d99697f89055c571e6'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'craft_description'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8b85090515824fa4bcd332fabe71fc98'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'metadata_json'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sn_glider_source_artifact_m2m'
                        id: '8cc553e9cb6942a182f2ea78ae64dc1a'
                        key: {
                            application_file: 'bac57f0852a4b79b54f6fe5b3547f075'
                            source_artifact: 'f53d5fd4c6e248d490a664bb24095f14'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8d12254da7f0406389a6a646cee779aa'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'index_json'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8d2468567a284af7ba82dd4cd4e9952f'
                        deleted: true
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'by'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8e98fab3dcfc40ec89d9d4585ad23a2e'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'store'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '8f9e6c8fa33342ee82e9572151274496'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'manifest_size'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '912529c96a1d41fd99d75a8f1a9175b4'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '9326bb4d3aac4bb7ba1cd71f40cc509b'
                        key: {
                            name: 'x_snc_csp_store_revision'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '948a51131eb54c508f992a0cb1adf673'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'current_index_seq'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '95adfd46de914803b1f87e926469183c'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '9dfeaf3a3a884f32a51445c60af13929'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'craft'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '9e18ebe024a74b588e5117da1074a1d6'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'store'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a1f5d80131b54478a7a990aa0905ef63'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'current_index_seq'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a260c46eaafb40f4956c4d76d5e5cd2c'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'frontmatter_json'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a3430c42311c4f6d8c28b160aa639221'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'index_digest'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a3f7a3f81cc2436c8305a4afd9282916'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'group'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a421f89704be47e1907b8595704b9b19'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'curator_json'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a4f0e27848d34d1694169f0c04472efc'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a551296028d045ecaf1248c103e2939c'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'store'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a7279ec5102e4b699ccceb5f38b122b5'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'path_hash'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'a9ba2f45a46944fb8d3f8f4a319eadb1'
                        key: {
                            sys_security_acl: 'd0a265bcfa194020b9fb24ccd7e7340c'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'aa7451ffb81b4dd4a5755c18da1089c7'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'craft_name'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_user_role'
                        id: 'aadc1cfe00944f08aab093059ec57c6a'
                        key: {
                            name: 'x_snc_csp_store.writer'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ab2e9f8bb16947a98b8e30cca8513c17'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'name'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ab377f06f37144ebb1d5eb1d408f2211'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'craft'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'abdb9b317d4d4d178e253c859f38bdc8'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'seq'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'af872a4cf9ea48f9bea6e8740119742c'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'tags'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'afe21246da0c4e5e9f81f68d730b0100'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'deprecated'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b26d27e2cea2474d857a3ca271f6e2b0'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'guidelines'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b4dd27d113084d5790154d92857ee484'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'owner'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b609e5eb0baa40ee8846ef17a142d1cf'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'revoked'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: 'b6e29f7312044e2e9a6b0cd16e03fdd0'
                        key: {
                            name: 'x_snc_csp_store_craft'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b749cd714f184347b85bb916d27257b7'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'updated_at'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: 'b9c014c0e7194c0fa1630e701feae838'
                        key: {
                            name: 'x_snc_csp_store_usage'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'ba2b6a32d9c54a1ba2a1792cd5104b76'
                        key: {
                            sys_security_acl: '6c81a0636e4f4b639193c18f5c463d06'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'ba954befb1ee46efa80e68ad5a6585f1'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'seq'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'bd81326d90f54cf186a2429f75bb067f'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'name'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'be3af316456c4a638262f91414a6b870'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'published_by'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'befb7dbd17ac4968b32a8cddb5e9f09f'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'updated_at'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'bf472d578c024380a9594fe1c7e84632'
                        key: {
                            sys_security_acl: '5f871275103842f8ab67916e0e7e3923'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'bfd2169036944682bedfa7dfce2326a3'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'c20f297ab6d54fe2ad93f1206f93196c'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'use_count'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'c4546e4e843a4d1ebe9a7176cb1b8e9e'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'name'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'c5f202f88ea343a68cba298c36e243f9'
                        key: {
                            sys_security_acl: '0e0e64932e994953b99d5473e8a649dc'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'c69d0381b4a8484fba4acac38dc45084'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'c89a1439a2aa4e8b81ebab59e40cd5ea'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'metadata_digest'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'cadfe6815cd4403c825678f418276495'
                        key: {
                            sys_security_acl: '1f9c21efc55f4a5dad74703d94fbb483'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'cb0e3901318c4ee8a30818ecf0b01f8b'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'state'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'cc01fe017c684c1a936085a2f0165f77'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'user'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'cc5b6e69337e4e39b8f6d415d83725b4'
                        key: {
                            sys_security_acl: '288ae738100c46abb4fd3e660c006d43'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'cc5c500584804833b5c3118ff0282f97'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'revision'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'cc5d9d03b45c4e4fb199dcf317fc57dc'
                        deleted: true
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'by'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ce4635f8bb594084b4062ca9e82076c1'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'deleted'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'ce470255b26141888c42055779fb84ec'
                        key: {
                            logical_table_name: 'x_snc_csp_store_revision'
                            col_name_string: 'craft,digest'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'ce5f00820bd44942bc6cef6196661ca4'
                        key: {
                            logical_table_name: 'x_snc_csp_store_store'
                            col_name_string: 'path'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'd017e7f45c4c40f28fc12c3c099cc252'
                        key: {
                            sys_security_acl: 'b65e5429b0854f08b9eac4581fb7c446'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'd03add25eed24dd9b09fc647b17c4da0'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'level'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'd10588767cb346d0aa14925b84b95326'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'audience'
                            value: 'personal'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'd43ac842f07b46ab965b11942fc8c51c'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: 'd5298264115c439d91b702014afec5ba'
                        key: {
                            name: 'x_snc_csp_store_store'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'd5ac422281ee472c93e70c802ca54967'
                        key: {
                            sys_security_acl: '652c580740154df7a00cfdbd5ac836d4'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'd5e6130bbb83401da1d48f377c1e9614'
                        key: {
                            sys_security_acl: '94469bcee1d04053a24eb3291c68e2ab'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'd747345e2f114e84b82f5ef421bff52f'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'path'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: 'dc6b52ad0d444f90aba3c595cd6bef54'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'dd0eb0b7cc2a4bfc98f5767304a72f0f'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'level'
                            value: 'write'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ddac8baac5464559b5563455bff921c0'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'deleted'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'ddd025f973684d18840222ad211ee290'
                        key: {
                            logical_table_name: 'x_snc_csp_store_member'
                            col_name_string: 'store,user,group'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'dee47b356e1a4f498978c518f2f93cc1'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'craft_description'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'df32319d7e87425d9da9c97f8264bb22'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'store'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'e1d7412907444123953cad103797167f'
                        key: {
                            sys_security_acl: 'a84e58c6c5734ac8a9a313050ccf5483'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e27c1c9794144fdaa593458054a01002'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'size'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e2b458b7c35c4e629173963e9725c2eb'
                        key: {
                            name: 'x_snc_csp_store_member'
                            element: 'user'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_user_role_contains'
                        id: 'e35b97171f074684b433a1f9f3b6efa6'
                        key: {
                            role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                            contains: {
                                id: 'aadc1cfe00944f08aab093059ec57c6a'
                                key: {
                                    name: 'x_snc_csp_store.writer'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e576b182d2a64074ae7dbe82d3735930'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'digest'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'e63eab247c204084ba4f1f7ac9e06b38'
                        key: {
                            logical_table_name: 'x_snc_csp_store_asset'
                            col_name_string: 'revision,path_hash'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: 'e821d599481643118fb2f96a4f8233f9'
                        key: {
                            name: 'x_snc_csp_store_store'
                        }
                    },
                    {
                        table: 'sys_user_role_contains'
                        id: 'e909bd3a7cac47d9986f32c637a40187'
                        key: {
                            role: {
                                id: 'aadc1cfe00944f08aab093059ec57c6a'
                                key: {
                                    name: 'x_snc_csp_store.writer'
                                }
                            }
                            contains: {
                                id: '016ff3233a10487785bd888646d9ac2d'
                                key: {
                                    name: 'x_snc_csp_store.reader'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e931ba8ff3484f39aa6c7ddccd080c76'
                        key: {
                            name: 'x_snc_csp_store_index_ver'
                            element: 'craft'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e95b07aa373c4be9a00e2ba958bf485d'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'craft_id'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e989ee62ebd446af9f94216575c7f536'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'craft'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'ea2990a9144c4b34a1b1740174e28e7f'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'audience'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'ea872bdfcad346f79fc3e16b6da0fc53'
                        key: {
                            sys_security_acl: '50130989c2d140c0a8e4d38ff7a35705'
                            sys_user_role: {
                                id: '016ff3233a10487785bd888646d9ac2d'
                                key: {
                                    name: 'x_snc_csp_store.reader'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'eb2768a9ffed4edfa919befed20987fa'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'meta_json'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ec3e2f3df0f0468cab4095f16b6fc125'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'craft_name'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'ed7a0d5196724acba97dd0cd1a8064a4'
                        key: {
                            sys_security_acl: '70b9be58095647e6ac175d7b6605e928'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'ef7e1cd0cafb4810bc8666789a297f76'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'path'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f01797bd8d9345c78d9cf00917a34cb2'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'deleted'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'f087e0c70427428abe09bebe9d7177c5'
                        key: {
                            name: 'x_snc_csp_store_asset'
                            element: 'path_hash'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: 'f09586796f99449dac426bc587d90b23'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'audience'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f100e833924044858f9dc692ed9cf05b'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'expires_at'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'f316e5d12b754eb98651397bc3ed255b'
                        key: {
                            name: 'x_snc_csp_store_craft'
                            element: 'store'
                        }
                    },
                    {
                        table: 'sn_glider_source_artifact'
                        id: 'f53d5fd4c6e248d490a664bb24095f14'
                        key: {
                            name: 'aiux-source bac57f0852a4b79b54f6fe5b3547f075'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f647e71db9e04f35aff49714404d5f88'
                        key: {
                            name: 'x_snc_csp_store_usage'
                            element: 'craft'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'f667abacb1714160bc6866d0a39ba128'
                        key: {
                            sys_security_acl: 'c5518399c7ca45c9af3272daaf99d1b5'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'fb22a79c8e1d45958df84c2c17d50b6d'
                        key: {
                            name: 'x_snc_csp_store_upload'
                            element: 'state'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'fb58c5d56f1f4f7fa488c0158fbe70fa'
                        key: {
                            name: 'x_snc_csp_store_revision'
                            element: 'published_at'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'fb7073274b3245499b05c1396e4081fe'
                        key: {
                            sys_security_acl: 'd48c03a2c46e4c4aa53ed13bb10f1c89'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'fd5c882860ff4376ab4a4342212fcafb'
                        key: {
                            sys_security_acl: '204516471b6346f1b2475aebc2ec95ac'
                            sys_user_role: {
                                id: '499736fbd26a44ba93b657d8b1897e03'
                                key: {
                                    name: 'x_snc_csp_store.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'fd79cfaf6fe34697978b9a4f127a1991'
                        key: {
                            logical_table_name: 'x_snc_csp_store_index_ver'
                            col_name_string: 'craft,seq'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'fe9b5afa96bc4707881125381e7eb6f3'
                        key: {
                            name: 'x_snc_csp_store_store'
                            element: 'owner'
                            language: 'en'
                        }
                    },
                ]
            }
        }
    }
}
