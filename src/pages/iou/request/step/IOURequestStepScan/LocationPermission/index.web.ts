import CONST from '@src/CONST';

import type {PermissionStatus} from 'react-native-permissions';

import {RESULTS} from 'react-native-permissions';

let rememberedPermissionStatus: PermissionStatus | undefined;

function requestLocationPermission(): Promise<PermissionStatus> {
    return new Promise((resolve) => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                () => {
                    rememberedPermissionStatus = RESULTS.GRANTED;
                    resolve(RESULTS.GRANTED);
                },
                (error) => {
                    rememberedPermissionStatus = undefined;
                    resolve(error.TIMEOUT || error.POSITION_UNAVAILABLE ? RESULTS.BLOCKED : RESULTS.DENIED);
                },
                {
                    timeout: CONST.GPS.TIMEOUT,
                    enableHighAccuracy: true,
                },
            );
        } else {
            resolve(RESULTS.UNAVAILABLE);
        }
    });
}

function getLocationPermission(): Promise<PermissionStatus> {
    return new Promise((resolve) => {
        if (!navigator.geolocation) {
            resolve(RESULTS.UNAVAILABLE);
            return;
        }
        if (typeof navigator.permissions?.query !== 'function') {
            resolve(rememberedPermissionStatus ?? RESULTS.DENIED);
            return;
        }
        try {
            navigator.permissions
                .query({name: 'geolocation'})
                .then((result) => {
                    if (result.state === 'prompt') {
                        resolve(RESULTS.DENIED);
                        return;
                    }
                    resolve(result.state === 'granted' ? RESULTS.GRANTED : RESULTS.BLOCKED);
                })
                // Some browsers reject a geolocation query, and the scan submit waits on this result
                .catch(() => resolve(RESULTS.UNAVAILABLE));
        } catch {
            resolve(RESULTS.UNAVAILABLE);
        }
    });
}

export {requestLocationPermission, getLocationPermission};
