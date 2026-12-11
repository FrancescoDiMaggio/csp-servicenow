// Route entry points of the CSP Scripted REST API (see src/fluent/api.now.ts).
import { run } from './errors.js'
import { commit } from './commit.js'
import { getCraft, listCrafts, revisionFileChunk, revisionFiles } from './crafts.js'
import { appendChunk, completeUpload, createUpload } from './uploads.js'
import { buildGraph } from './graph.js'
import { inspectCraft } from './inspect.js'
import { createStore, getStore, limits, searchStores, updateStore, whoami as whoamiImpl } from './stores.js'

export function whoami(request, response) {
    run(whoamiImpl, request, response, { body: false })
}

export function getLimits(request, response) {
    run(limits, request, response, { body: false })
}

export function storesGet(request, response) {
    run(getStore, request, response)
}

export function storesCreate(request, response) {
    run(createStore, request, response)
}

export function storesUpdate(request, response) {
    run(updateStore, request, response)
}

export function storesSearch(request, response) {
    run(searchStores, request, response)
}

export function craftsList(request, response) {
    run(listCrafts, request, response)
}

export function craftsGet(request, response) {
    run(getCraft, request, response)
}

export function revisionsFiles(request, response) {
    run(revisionFiles, request, response)
}

export function craftsCommit(request, response) {
    run(commit, request, response)
}

export function craftsInspect(request, response) {
    run(inspectCraft, request, response)
}

export function graphGet(request, response) {
    run(buildGraph, request, response, { body: false })
}

export function revisionsFileChunk(request, response) {
    run(revisionFileChunk, request, response)
}

export function uploadsCreate(request, response) {
    run(createUpload, request, response)
}

export function uploadsAppend(request, response) {
    run(appendChunk, request, response)
}

export function uploadsComplete(request, response) {
    run(completeUpload, request, response)
}
