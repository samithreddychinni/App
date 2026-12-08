import {getActiveProductMarketingAnnouncement, isProductMarketingAnnouncementDismissed} from '@libs/ProductMarketingWindowUtils';
import type {ProductMarketingAnnouncement} from '@libs/ProductMarketingWindowUtils';

import CONST from '@src/CONST';
import ROUTES from '@src/ROUTES';

const activeAnnouncement: ProductMarketingAnnouncement = {
    updateKey: CONST.MARKETING_WINDOW_UPDATE_KEYS.PRODUCT_UPDATE_DECEMBER_2026_INSIGHTS,
    visual: {type: 'illustration', name: 'Rules'},
    heading: 'productMarketingWindow.insights.heading',
    body: 'productMarketingWindow.insights.body',
    ctaLabel: 'common.tryItOut',
    ctaDestination: {type: 'route', route: ROUTES.INSIGHTS.getRoute(CONST.INSIGHTS.DASHBOARD.SPEND)},
};

const OLDER_UPDATE_KEY = 'productUpdateOctober2026';
// A key a future release will add that this client has never heard of, which marks the client as stale.
const UNKNOWN_UPDATE_KEY = 'productUpdateJanuary2027';

describe('ProductMarketingWindowUtils', () => {
    describe('getActiveProductMarketingAnnouncement', () => {
        it('returns null for non-admins', () => {
            expect(getActiveProductMarketingAnnouncement(false)).toBeNull();
        });

        it('returns the Insights launch announcement for admins', () => {
            const announcement = getActiveProductMarketingAnnouncement(true);
            expect(announcement).toEqual({
                updateKey: CONST.MARKETING_WINDOW_UPDATE_KEYS.PRODUCT_UPDATE_DECEMBER_2026_INSIGHTS,
                visual: {type: 'image', source: expect.anything()},
                heading: 'productMarketingWindow.insights.heading',
                body: 'productMarketingWindow.insights.body',
                ctaLabel: 'common.tryItOut',
                ctaDestination: {type: 'route', route: ROUTES.INSIGHTS.getRoute(CONST.INSIGHTS.DASHBOARD.SPEND)},
            });
        });
    });

    describe('isProductMarketingAnnouncementDismissed', () => {
        it('returns false when there is no announcement', () => {
            expect(isProductMarketingAnnouncementDismissed(null, activeAnnouncement.updateKey)).toBe(false);
        });

        it('returns false when no update was dismissed yet', () => {
            expect(isProductMarketingAnnouncementDismissed(activeAnnouncement, undefined)).toBe(false);
            expect(isProductMarketingAnnouncementDismissed(activeAnnouncement, '')).toBe(false);
        });

        it('returns true when the active update key matches the last dismissed key', () => {
            expect(isProductMarketingAnnouncementDismissed(activeAnnouncement, activeAnnouncement.updateKey)).toBe(true);
        });

        it('returns false when the last dismissed key belongs to an older update', () => {
            expect(isProductMarketingAnnouncementDismissed(activeAnnouncement, OLDER_UPDATE_KEY)).toBe(false);
        });

        it('returns true when the last dismissed key is unknown to this client', () => {
            expect(isProductMarketingAnnouncementDismissed(activeAnnouncement, UNKNOWN_UPDATE_KEY)).toBe(true);
        });
    });
});
