# `react-fast-pdf` patches

### [react-fast-pdf+1.0.51+001+page-count-and-navigation.patch](react-fast-pdf+1.0.51+001+page-count-and-navigation.patch)

- Reason:

    ```
    This patch lets PDFPreviewer report the number of pages (onLoadSuccess) and the page on screen (onPageChange), and move to a page (ref.setPage), so the receipt viewer can show "Page 1 of 3" with previous/next buttons.
    ```

- Upstream PR/issue: TODO, react-fast-pdf is an Expensify library, so the change moves there and this patch is replaced by a version bump
- E/App issue: https://github.com/Expensify/App/issues/110798
- PR introducing patch: TODO
