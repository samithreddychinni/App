import ONYXKEYS from '@src/ONYXKEYS';

import useOnyx from './useOnyx';

/**
 * Whether the account's personal expense rules are known. The server leaves the list out when the account has no rules, so a
 * missing list means "no rules" only after the account's data has loaded. Every save replaces the whole list on the server, so
 * saving before that would delete the rules that haven't arrived yet, e.g. right after switching to another account as a copilot.
 */
function useHasLoadedExpenseRules(): boolean {
    const [expenseRules] = useOnyx(ONYXKEYS.NVP_EXPENSE_RULES);
    // Persisted and cleared on an account switch, so an account without rules can still add one offline after a reload
    const [lastOpenAppSuccessID] = useOnyx(ONYXKEYS.LAST_OPEN_APP_SUCCESS_ID);
    // Covers sessions that only ran ReconnectApp
    const [hasFreshAppData] = useOnyx(ONYXKEYS.RAM_ONLY_HAS_FRESH_APP_DATA);

    return !!expenseRules || !!lastOpenAppSuccessID || !!hasFreshAppData;
}

export default useHasLoadedExpenseRules;
