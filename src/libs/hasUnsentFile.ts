import {getAllIncludingOngoing} from '@userActions/PersistedRequests';

import canPersistRequest from './canPersistRequest';

/**
 * Whether a receipt or attachment is still waiting to be sent or is uploading. On web such a file exists only in this page,
 * so reloading the page loses it.
 */
function hasUnsentFile(): boolean {
    return getAllIncludingOngoing().some((request) => !canPersistRequest(request));
}

export default hasUnsentFile;
