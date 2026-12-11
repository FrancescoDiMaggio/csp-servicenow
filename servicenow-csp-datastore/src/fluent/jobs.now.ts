import { ScheduledScript } from '@servicenow/sdk/core'
import { cleanupJob } from '../server/cleanup.js'

// Hourly: expired upload sessions and orphan crafts (see src/server/cleanup.js).
ScheduledScript({
    $id: Now.ID['job-cleanup'],
    name: 'CSP DataStore cleanup',
    active: true,
    frequency: 'periodically',
    executionInterval: { hours: 1 },
    timeZone: 'UTC',
    script: cleanupJob,
})
