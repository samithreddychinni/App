import * as API from '@libs/API';
import type {ApiRequestCommandParameters} from '@libs/API/types';
import {SIDE_EFFECT_REQUEST_COMMANDS} from '@libs/API/types';
import Log from '@libs/Log';
import {getIsOffline} from '@libs/NetworkState';

import CONST from '@src/CONST';
import type {OnyxData} from '@src/types/onyx/Request';

import type {OnyxKey} from 'react-native-onyx';
import type {ValueOf} from 'type-fest';

import Onyx from 'react-native-onyx';

// Workspace ownership transfers are sent without the request queue, so one that didn't go through is never replayed later

type OwnershipChangeCommand = ValueOf<
    Pick<
        typeof SIDE_EFFECT_REQUEST_COMMANDS,
        | 'REQUEST_WORKSPACE_OWNER_CHANGE'
        | 'QUEUE_BULK_TRANSFER_POLICY_BILLING_OWNER'
        | 'ADD_BILLING_CARD_AND_REQUEST_WORKSPACE_OWNER_CHANGE'
        | 'VERIFY_SETUP_INTENT_AND_REQUEST_POLICY_OWNER_CHANGE'
    >
>;

/**
 * Sends a request that can transfer workspace ownership. It is never persisted, because a replay could transfer ownership after the user has given up:
 * offline or on a network error the failureData is applied instead.
 */
function requestOwnershipChange<TCommand extends OwnershipChangeCommand, TKey extends OnyxKey>(
    command: TCommand,
    params: ApiRequestCommandParameters[TCommand],
    {optimisticData = [], successData, failureData = []}: OnyxData<TKey>,
) {
    // Applied before waiting, so the page shows loading and can't start a second transfer
    Onyx.update(optimisticData)
        .then(() => API.waitForWrites(command))
        .then(() => {
            if (getIsOffline()) {
                return Onyx.update(failureData);
            }
            // eslint-disable-next-line rulesdir/no-api-side-effects-method -- API.write would persist the request and replay it later
            return API.makeRequestWithSideEffects(command, params, {successData, failureData}).then((response) => {
                // A 460 skips failureData, which would leave the page loading
                return response?.jsonCode === CONST.JSON_CODE.ADMIN_REQUIRED ? Onyx.update(failureData) : undefined;
            });
        })
        .catch((error: unknown) => {
            Log.hmmm(`[Policy] ${command} request failed`, {error: String(error)});
            return Onyx.update(failureData);
        });
}

export default requestOwnershipChange;
