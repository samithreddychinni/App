import {act, render} from '@testing-library/react-native';

import type UseDiscardChangesConfirmationOptions from '@hooks/useDiscardChangesConfirmation/types';

import Navigation from '@libs/Navigation/Navigation';

import CreateFieldsPage from '@pages/workspace/fields/CreateFieldsPage';
import FieldsAddListValuePage from '@pages/workspace/fields/FieldsAddListValuePage';
import FieldsEditValuePage from '@pages/workspace/fields/FieldsEditValuePage';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import ROUTES from '@src/ROUTES';

import type * as ReactTypes from 'react';

import React from 'react';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

const mockSuppressDiscardPrompt = jest.fn();
let mockDiscardOptions: UseDiscardChangesConfirmationOptions | undefined;
let mockOnSubmit: (values: Record<string, string>) => void = () => {};
let mockOnValueChange: ((value: string) => void) | undefined;

jest.mock('@hooks/useDiscardChangesConfirmation', () => (options: UseDiscardChangesConfirmationOptions) => {
    mockDiscardOptions = options;
    return {suppressDiscardPrompt: mockSuppressDiscardPrompt};
});
jest.mock('@components/Form/FormProvider', () => {
    const {forwardRef} = jest.requireActual<typeof ReactTypes>('react');
    return forwardRef(({onSubmit, children}: {onSubmit: (values: Record<string, string>) => void; children: unknown}, _ref) => {
        mockOnSubmit = onSubmit;
        return typeof children === 'function' ? null : (children as React.ReactNode);
    });
});
jest.mock('@components/Form/InputWrapper', () => ({onValueChange}: {onValueChange?: (value: string) => void}) => {
    mockOnValueChange = onValueChange;
    return null;
});
jest.mock(
    '@components/ScreenWrapper',
    () =>
        ({children}: {children: React.ReactNode}) =>
            children,
);
jest.mock(
    '@pages/workspace/AccessOrNotFoundWrapper',
    () =>
        ({children}: {children: React.ReactNode}) =>
            children,
);
jest.mock('@components/Header/composed/HeaderWithBackButtonAndTitle', () => () => null);
jest.mock('@hooks/useLocalize', () => () => ({translate: (key: string) => key, localeCompare: (a: string, b: string) => a.localeCompare(b)}));
jest.mock('@hooks/useAutoFocusInput', () => () => ({inputCallbackRef: () => {}}));
jest.mock('@hooks/useReviewWorkspaceSettingsTaskCompletion', () => () => () => undefined);
jest.mock('@libs/Navigation/Navigation', () => ({goBack: jest.fn(), navigate: jest.fn()}));
jest.mock('@userActions/Policy/ReportField', () => ({
    createReportField: jest.fn(),
    setInitialCreateReportFieldsForm: jest.fn(),
    createReportFieldsListValue: jest.fn(),
    addReportFieldListValue: jest.fn(),
    renameReportFieldsListValue: jest.fn(),
}));

const FEATURE = CONST.POLICY.MORE_FEATURES.ARE_REPORT_FIELDS_ENABLED;
const FEATURE_KEY = CONST.POLICY.POLICY_FEATURE.REPORTS;

function renderCreatePage() {
    return render(
        <CreateFieldsPage
            policy={undefined}
            policyID="1"
            isInvoiceField={false}
            listValuesRoute={ROUTES.HOME}
            getTypeSelectorRoute={() => ROUTES.HOME}
            initialListValueRoute={ROUTES.HOME}
            featureName={FEATURE}
            testID="create"
        />,
    );
}

describe('Report fields discard changes', () => {
    beforeAll(() => Onyx.init({keys: ONYXKEYS}));

    beforeEach(async () => {
        jest.clearAllMocks();
        mockDiscardOptions = undefined;
        mockOnValueChange = undefined;
        await Onyx.clear();
    });

    it('guards a new field draft from every step of the flow', async () => {
        // Given a new field with nothing entered yet
        await Onyx.set(ONYXKEYS.FORMS.WORKSPACE_REPORT_FIELDS_FORM_DRAFT, {name: '', type: '', initialValue: ''});
        renderCreatePage();
        await waitForBatchedUpdatesWithAct();

        // Then leaving does not prompt, because nothing would be lost
        expect(mockDiscardOptions?.shouldPromptWhenUnfocused).toBe(true);
        expect(mockDiscardOptions?.getHasUnsavedChanges()).toBe(false);

        // When a list value is added on a later step
        await act(() => Onyx.merge(ONYXKEYS.FORMS.WORKSPACE_REPORT_FIELDS_FORM_DRAFT, {listValues: ['A']}));
        await waitForBatchedUpdatesWithAct();

        // Then dismissing would lose it, so the guard reports unsaved changes
        expect(mockDiscardOptions?.getHasUnsavedChanges()).toBe(true);

        // When the field is saved
        act(() => mockOnSubmit({name: 'Field', type: CONST.REPORT_FIELD_TYPES.LIST, initialValue: ''}));

        // Then the prompt is suppressed before leaving, because nothing is discarded
        expect(mockSuppressDiscardPrompt.mock.invocationCallOrder.at(0)).toBeLessThan(jest.mocked(Navigation.goBack).mock.invocationCallOrder.at(0) ?? 0);
    });

    it('guards text typed on Add value until it is saved', async () => {
        // Given the Add value page with an empty input
        render(
            <FieldsAddListValuePage
                policy={undefined}
                policyID="1"
                featureName={FEATURE}
                policyFeature={FEATURE_KEY}
                expectedTarget={CONST.REPORT_FIELD_TARGETS.EXPENSE}
                testID="add"
            />,
        );
        await waitForBatchedUpdatesWithAct();
        expect(mockDiscardOptions?.getHasUnsavedChanges()).toBe(false);

        // When a value is typed but not saved
        act(() => mockOnValueChange?.('C'));

        // Then leaving would lose it, and Discard after a click outside closes the whole panel
        expect(mockDiscardOptions?.getHasUnsavedChanges()).toBe(true);
        expect(mockDiscardOptions?.shouldCloseRHPOnDiscard).toBe(true);

        // When the value is saved
        act(() => mockOnSubmit({valueName: 'C'}));

        // Then the prompt is suppressed for the intentional navigation
        expect(mockSuppressDiscardPrompt).toHaveBeenCalled();
    });

    it('guards a renamed draft value only while it differs from the saved name', async () => {
        // Given the Edit value page of a draft value
        await Onyx.set(ONYXKEYS.FORMS.WORKSPACE_REPORT_FIELDS_FORM_DRAFT, {name: 'Field', type: CONST.REPORT_FIELD_TYPES.LIST, initialValue: '', listValues: ['A']});
        render(
            <FieldsEditValuePage
                policy={undefined}
                policyID="1"
                valueIndex={0}
                featureName={FEATURE}
                policyFeature={FEATURE_KEY}
                testID="edit"
            />,
        );
        await waitForBatchedUpdatesWithAct();
        expect(mockDiscardOptions?.getHasUnsavedChanges()).toBe(false);

        // When the name is changed
        act(() => mockOnValueChange?.('A2'));

        // Then there is something to lose
        expect(mockDiscardOptions?.getHasUnsavedChanges()).toBe(true);

        // When the original name is typed back
        act(() => mockOnValueChange?.('A'));

        // Then nothing would be lost, so leaving does not prompt
        expect(mockDiscardOptions?.getHasUnsavedChanges()).toBe(false);
    });
});
