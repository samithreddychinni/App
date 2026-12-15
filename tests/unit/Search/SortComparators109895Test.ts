import type {CurrencyListActionsContextType} from '@components/CurrencyListContextProvider/types';
import type {LocalizedTranslate} from '@components/LocaleContextProvider';
import type {ReportActionListItemType} from '@components/Search/SearchList/ListItem/types';
import type {SearchQueryJSON} from '@components/Search/types';

import {buildSearchQueryJSON, getQueryHashWithoutFilters} from '@libs/SearchQueryUtils';
import {getSortedSections, mapFiltersFormToLabelValueList} from '@libs/SearchUIUtils';

import CONST from '@src/CONST';
import type {TranslationParameters, TranslationPaths} from '@src/languages/types';
import type {SearchAdvancedFiltersForm} from '@src/types/form';

const localeCompare = (a: string, b: string) => a.localeCompare(b);
const translate: LocalizedTranslate = <TPath extends TranslationPaths>(path: TPath, ...parameters: TranslationParameters<TPath>) =>
    parameters.length ? `${path}:${String(parameters.at(0))}` : path;
const convertToDisplayStringWithoutCurrency: CurrencyListActionsContextType['convertToDisplayStringWithoutCurrency'] = (amount) => String(amount);

describe('109895 sort comparators on always-mounted/core paths', () => {
    it('Candidate 1: getQueryHashWithoutFilters does not throw when a flatFilter value is undefined', () => {
        const base = buildSearchQueryJSON('type:expense tag:a,b');
        expect(base).toBeDefined();
        const queryWithUndefinedValue: SearchQueryJSON = {
            ...(base as SearchQueryJSON),
            flatFilters: [
                {
                    key: CONST.SEARCH.SYNTAX_FILTER_KEYS.TAG,
                    filters: [
                        {operator: CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO, value: undefined as unknown as string},
                        {operator: CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO, value: 'b'},
                    ],
                },
            ],
        };

        expect(() => getQueryHashWithoutFilters(queryWithUndefinedValue, new Set())).not.toThrow();
    });

    it('Candidate 2: mapFiltersFormToLabelValueList does not throw when a filter array is frozen', () => {
        const form: Partial<SearchAdvancedFiltersForm> = {
            type: CONST.SEARCH.DATA_TYPES.EXPENSE,
            tag: Object.freeze(['tagB', 'tagA']) as unknown as string[],
        };

        expect(() => mapFiltersFormToLabelValueList(form, new Set(), undefined, translate, undefined, localeCompare, convertToDisplayStringWithoutCurrency)).not.toThrow();
    });

    it('Candidate 3: getSortedSections (chat) does not throw when reportAction.created is null', () => {
        const actions = [
            {
                reportActionID: '1',
                actionName: CONST.REPORT.ACTIONS.TYPE.ADD_COMMENT,
                created: null as unknown as string,
                reportID: '100',
            },
            {
                reportActionID: '2',
                actionName: CONST.REPORT.ACTIONS.TYPE.ADD_COMMENT,
                created: '2026-01-01 00:00:00.000',
                reportID: '100',
            },
        ] as unknown as ReportActionListItemType[];

        expect(() => getSortedSections(CONST.SEARCH.DATA_TYPES.CHAT, actions, localeCompare, translate)).not.toThrow();
    });
});
