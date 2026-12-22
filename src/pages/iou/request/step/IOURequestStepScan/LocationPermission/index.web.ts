import CONST from '@src/CONST';

import type {PermissionStatus} from 'react-native-permissions';

import {RESULTS} from 'react-native-permissions';

function requestLocationPermission(): Promise<PermissionStatus> {
    return new Promise((resolve) => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                () => resolve(RESULTS.GRANTED),
                (error) => resolve(error.TIMEOUT || error.POSITION_UNAVAILABLE ? RESULTS.BLOCKED : RESULTS.DENIED),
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

async function getLocationPermission(): Promise<PermissionStatus> {
    if (!navigator.geolocation) {
        return RESULTS.UNAVAILABLE;
    }
    try {
        const {state} = await navigator.permissions.query({name: 'geolocation'});
        if (state === 'prompt') {
            return RESULTS.DENIED;
        }
        return state === 'granted' ? RESULTS.GRANTED : RESULTS.BLOCKED;
    } catch {
        // The status can't be queried here (Android WebView has no navigator.permissions), so let the location read run and the browser ask for consent
        return RESULTS.GRANTED;
    }
}

export {requestLocationPermission, getLocationPermission};
