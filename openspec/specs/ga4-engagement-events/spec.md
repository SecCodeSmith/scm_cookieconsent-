# ga4-engagement-events Specification

## Purpose

Defines the GA4 events the storefront emits for conversions that are not purchases: leads, click-to-contact, outbound links, document downloads and product engagement. Merchants can then measure and mark as key events everything a visitor does to get in touch or show interest, without sending personal data.

## Requirements

### Requirement: Delivery of engagement events
Engagement events SHALL be routed by the existing tag mode and pending queue. `add_to_wishlist` carries `items`, so it SHALL use the ecommerce shape: GTM gets `{ ecommerce: null }` followed by `{ event, ecommerce }`, and direct mode gets a `gtag` event. Every other engagement event SHALL use the flat shape with no `ecommerce` key. Every engagement event SHALL carry `page_type`. A page view SHALL emit at most 30 engagement events. Further events SHALL be dropped silently (red team F10).

#### Scenario: Click-to-contact hammered
- **WHEN** a script clicks a `tel:` link 100 times on one page
- **THEN** at most 30 engagement events reach `dataLayer`

#### Scenario: Lead in GTM mode
- **WHEN** the ecommerce target is `gtm` and a contact form is sent
- **THEN** the dataLayer receives `{ event: 'generate_lead', lead_source: 'contact_form', page_type: 'contact' }`

#### Scenario: Wishlist in GTM mode
- **WHEN** the ecommerce target is `gtm` and a product is added to a wishlist
- **THEN** the dataLayer receives `{ ecommerce: null }` followed by `{ event: 'add_to_wishlist', ecommerce: { currency, value, items: [ … ] } }`

### Requirement: Contact form lead
After the shop confirms that a contact form message was sent, the storefront SHALL emit `generate_lead` exactly once with `lead_source: 'contact_form'`. It SHALL NOT include the sender's e-mail, the subject or the message. A rejected submit SHALL NOT emit it.

#### Scenario: Message sent
- **WHEN** a visitor sends the contact form and the shop shows its success confirmation
- **THEN** one `generate_lead` event is emitted with `lead_source: 'contact_form'`

#### Scenario: Message rejected
- **WHEN** the contact form is rejected because the e-mail is invalid
- **THEN** no `generate_lead` event is emitted

#### Scenario: Contact page opened again
- **WHEN** the visitor later opens the contact page again without sending a message
- **THEN** no `generate_lead` event is emitted

### Requirement: Newsletter lead
After the newsletter module confirms a new subscription, the storefront SHALL emit `generate_lead` exactly once with `lead_source: 'newsletter'` and `form_location` (`footer`, `registration` or `other`). An already-subscribed e-mail, an invalid e-mail or an unsubscribe SHALL NOT emit it. The event SHALL NOT include the e-mail.

#### Scenario: New subscriber
- **WHEN** a visitor subscribes with a new e-mail in the footer form
- **THEN** one `generate_lead` event is emitted with `lead_source: 'newsletter'` and `form_location: 'footer'`

#### Scenario: Footer form sent without a page reload
- **WHEN** the footer newsletter form confirms a subscription without reloading the page
- **THEN** the `generate_lead` event is emitted on the visitor's next storefront page view; a visitor who leaves the shop first is not counted

#### Scenario: Already subscribed
- **WHEN** the module answers that the e-mail is already registered
- **THEN** no `generate_lead` event is emitted

#### Scenario: Newsletter box ticked at registration
- **WHEN** a visitor creates an account with the newsletter checkbox ticked
- **THEN** `sign_up` and one `generate_lead` with `lead_source: 'newsletter'` and `form_location: 'registration'` are emitted

### Requirement: Click-to-contact
A click on a `tel:`, `mailto:` or `sms:` link, or on a WhatsApp (`wa.me`, `api.whatsapp.com`) or Messenger (`m.me`) link, SHALL emit `contact_click`. It SHALL carry `method` (`phone`, `email`, `sms`, `whatsapp` or `messenger`) and `link_location` (`header`, `footer`, `product`, `contact_page` or `other`). The number, address and link URL SHALL NOT be sent.

#### Scenario: Phone in the header
- **WHEN** a visitor clicks the shop phone number link in the header
- **THEN** one `contact_click` event is emitted with `method: 'phone'` and `link_location: 'header'`

#### Scenario: Payload inspected
- **WHEN** a visitor clicks a `mailto:` link
- **THEN** the emitted event contains no `@` and no link URL

### Requirement: Outbound link click
A click on a link to a host other than the shop's own host SHALL emit `outbound_click`, unless the same click is already reported as `contact_click`, `share` or `document_download`. It SHALL carry `link_domain` and `link_url` (scheme, host and path only, without query string or fragment, at most 100 characters). The click SHALL NOT be delayed or cancelled.

#### Scenario: Manufacturer website
- **WHEN** a visitor clicks `https://maker.example/catalog?ref=abc#top`
- **THEN** one `outbound_click` event is emitted with `link_domain: 'maker.example'` and `link_url: 'https://maker.example/catalog'`

#### Scenario: Internal link
- **WHEN** a visitor clicks a link to another page of the shop
- **THEN** no `outbound_click` event is emitted

### Requirement: Document download
A click on a link to a file with one of the extensions `pdf`, `doc`, `docx`, `xls`, `xlsx`, `csv`, `ppt`, `pptx`, `odt`, `ods`, `txt`, `zip`, `rar` or `7z`, or on a PrestaShop product attachment link, SHALL emit `document_download`. It SHALL carry `file_extension`, `file_name` (the file name, or for attachments the link text, at most 100 characters) and `link_url` without query string. A shop-host document SHALL NOT also emit `outbound_click`.

#### Scenario: Product data sheet attachment
- **WHEN** a visitor clicks the attachment `Data sheet` on a product page
- **THEN** one `document_download` event is emitted with `file_name: 'Data sheet'` and `page_type: 'product'`

#### Scenario: PDF on another host
- **WHEN** a visitor clicks `https://cdn.example/manual.pdf`
- **THEN** one `document_download` event is emitted with `file_extension: 'pdf'` and no `outbound_click` is emitted for the same click

### Requirement: Product media and content engagement
On product pages and quick-view, the storefront SHALL emit `select_content` with `item_id` for gallery thumbnails (`product_image`), the zoom or image modal (`product_zoom`), a product tab (`product_tab`, `content_id` = tab id) and a quick-view opened from a list (`quick_view`). Each `content_type`/`content_id` pair SHALL emit once per page view.

#### Scenario: Thumbnail clicked
- **WHEN** a visitor clicks the second gallery thumbnail on a product page
- **THEN** one `select_content` event is emitted with `content_type: 'product_image'` and the product's `item_id`

#### Scenario: Tab opened twice
- **WHEN** a visitor opens the product details tab, switches away and opens it again
- **THEN** exactly one `select_content` event with `content_type: 'product_tab'` is emitted for it

#### Scenario: Quick view from a category
- **WHEN** a visitor opens the quick view of a product on a category page
- **THEN** one `select_content` event is emitted with `content_type: 'quick_view'` and that product's `item_id`

### Requirement: Share
A click on a share button of the share-buttons module SHALL emit `share` with `method` (network name, such as `facebook`, `twitter`, `pinterest`), `content_type: 'product'` and `item_id`.

#### Scenario: Share on Facebook
- **WHEN** a visitor clicks the Facebook share button on a product page
- **THEN** one `share` event is emitted with `method: 'facebook'` and the product's `item_id`

### Requirement: Add to wishlist
When the wishlist module confirms that a product was added to a wishlist, the storefront SHALL emit `add_to_wishlist` with `currency`, `value` and one item in the shared GA4 item shape. Stores without the wishlist module SHALL emit nothing, and a failed or cancelled add SHALL NOT emit it.

#### Scenario: Product added to a wishlist
- **WHEN** a logged-in customer adds a product to a wishlist and the module confirms it
- **THEN** one `add_to_wishlist` event is emitted with that product's `item_id`, `price` and `item_variant` when a combination is selected

#### Scenario: Guest asked to log in
- **WHEN** a guest clicks the wishlist button and the module asks them to log in
- **THEN** no `add_to_wishlist` event is emitted

### Requirement: Link details withheld on sensitive pages
On the pages masked for Clarity (checkout, order confirmation, account, order history and detail, guest tracking, contact, cart and module pages), `outbound_click` SHALL carry only `link_domain` with no `link_url`. `document_download` SHALL carry only `file_extension`, with no `file_name` or `link_url`. Paths there can hold parcel numbers, e-mails or customer file names (red team F9, privacy M2).

#### Scenario: Carrier tracking link on the order detail page
- **WHEN** a customer clicks `https://tracking.carrier.example/parcel/PL123456789012/jan%40x.pl` on the order detail page
- **THEN** `outbound_click` carries `link_domain: 'tracking.carrier.example'` and no `link_url`

#### Scenario: Customer file on the order page
- **WHEN** a customer clicks `/upload/Jan_Kowalski_ID_card.pdf` on the order detail page
- **THEN** `document_download` carries `file_extension: 'pdf'` and no `file_name` or `link_url`

### Requirement: Engagement listeners never change page behaviour
The click listeners SHALL NOT call `preventDefault`, stop propagation or delay navigation. They SHALL keep working when the Google tag is blocked or absent.

#### Scenario: Ad blocker active
- **WHEN** the Google tag is blocked and a visitor clicks an outbound link
- **THEN** the link opens normally and no script error is thrown
