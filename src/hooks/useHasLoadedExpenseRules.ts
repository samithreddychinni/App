import ONYXKEYS from '@src/ONYXKEYS';

import useOnyx from './useOnyx';

/**
 * Whether the account's personal expense rules are known. The server leaves the list out when the account has no rules, so a
 * missing list means "no rules" only after the account's data has loaded. Every save replaces the whole list on the server, so
 * saving before that would delete the rules that haven't arrived yet, e.g. right after switching to another account as a copilot.
 */
function useHasLoadedExpenseRules(): boolean {
    const [expenseRules] = useOnyx(ONYXKEYS.NVP_EXPENSE_RULES);
    // Betas come with every full load and are cleared on an account switch. An incremental ReconnectApp doesn't return them, and
    // it may not return the rules either, so RAM_ONLY_HAS_FRESH_APP_DATA can't be used here.
    const [betas] = useOnyx(ONYXKEYS.BETAS);

    return !!expenseRules || !!betas;
}

export default useHasLoadedExpenseRules;
