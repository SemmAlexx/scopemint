# ScopeMint user guide

Open the app and try **Explore a sample**. Samples are visibly marked and use their own fictional business information. To create your own estimate, use **Business details**, save your contact information, then **Create estimate**.

## Prepare and finalize

Enter the project title, client name, validity date and line items. A quantity may have three decimal places; a unit price may have two. Use plain decimal numbers with a dot, without thousands separators or exponent notation. Choose USD, EUR, GBP or UAH. There is no conversion between currencies.

The summary shows each calculation. Discount is applied to the subtotal; your entered tax percentage applies to the discounted amount. ScopeMint does not decide which tax applies. Save drafts explicitly; navigating away from changed fields asks before discarding them.

**Finalize estimate** validates the required information and prepares the PDF before saving a final version. If text uses unsupported font characters, or a storage write fails, the app reports the issue and keeps the current fields available. A successful finalization downloads the PDF and makes that version read-only in the editor. No email is sent automatically.

To change a final estimate, choose **Create revision**. Its earlier PDFs keep the original scope and business information, even after you edit your business profile. Download any retained final version from its history.

## Archive and backup

Archive moves an estimate out of the active view while keeping its draft and final versions. Restore brings it back. Permanent deletion is available only for archived records and requires confirmation.

Use **Backup & privacy → Download backup** regularly. The JSON contains the entire saved workspace, including archived records. Keep it private: it is unencrypted and may contain client details.

Choose a backup file to restore. The app validates it before showing counts and asking for replacement confirmation. Download a current backup first. Restore replaces rather than merges the current workspace, and is atomic. An invalid file leaves the current workspace intact.

## Offline and device changes

Wait for **Offline ready** during the first online visit. You can then reopen the app, edit saved estimates and generate PDFs offline. Installation is available through the browser's app-install menu when supported. The install button appears only when the browser supplies an installation prompt.

The workspace belongs to this browser profile and hosting origin. Moving to a new device, browser or different site URL requires an exported backup. Private browsing, clearing browser data or browser eviction can remove local data. Requesting persistent storage may help when the browser grants it; it does not replace backups.

## Competing tabs and updates

If another tab saves first, the stale tab refuses its save and keeps its current unsent fields. Review or copy any fields you need before explicitly reloading that tab. ScopeMint does not silently merge competing edits.

An available app update asks you to save before reloading. The app replaces its own static cache, not its IndexedDB workspace. The version-1 data schema is preserved. Future schema changes require an explicit migration strategy.
