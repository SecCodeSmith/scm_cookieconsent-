{**
 * scm_cookieconsent — admin configuration page (tabbed)
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1 — free for SMB,
 *            paid license required for Enterprise. See the LICENSE file.
 *}

<link rel="stylesheet" href="{$scm_module_dir|escape:'html':'UTF-8'}views/css/admin.css">

<div class="scm-admin-wrapper">

    {* ============ HEADER ============ *}
    <div class="scm-admin-header">
        <div class="scm-admin-header-content">
            <div>
                <h2 class="scm-admin-title">
                    <i class="icon-shield"></i>
                    {l s='SCM Cookie Consent' mod='scm_cookieconsent'}
                </h2>
                <p class="scm-admin-subtitle">
                    {l s='Baner zgody na pliki cookie zgodny z RODO oraz Google Consent Mode v2' mod='scm_cookieconsent'}
                </p>
            </div>
            <div class="scm-admin-badges">
                <span class="scm-badge scm-badge-success"><i class="icon-check"></i> RODO</span>
                <span class="scm-badge scm-badge-success"><i class="icon-check"></i> GDPR</span>
                <span class="scm-badge scm-badge-info"><i class="icon-google"></i> Consent Mode v2</span>
            </div>
        </div>
    </div>

    {* ============ TABS ============ *}
    <ul class="nav nav-tabs scm-tabs" role="tablist">
        <li class="{if $scm_active_tab == 'settings'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=settings"><i class="icon-cogs"></i> {l s='Ustawienia' mod='scm_cookieconsent'}</a>
        </li>
        <li class="{if $scm_active_tab == 'texts'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=texts"><i class="icon-font"></i> {l s='Teksty' mod='scm_cookieconsent'}</a>
        </li>
        <li class="{if $scm_active_tab == 'categories'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories"><i class="icon-list"></i> {l s='Kategorie cookies' mod='scm_cookieconsent'}</a>
        </li>
        <li class="{if $scm_active_tab == 'integrations'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=integrations"><i class="icon-plug"></i> {l s='Integracje' mod='scm_cookieconsent'}</a>
        </li>
        <li class="{if $scm_active_tab == 'conversions'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=conversions" data-scm-tab="conversions"><i class="icon-shopping-cart"></i> {l s='Konwersje' mod='scm_cookieconsent'}</a>
        </li>
        <li class="{if $scm_active_tab == 'records'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=records" data-scm-tab="records"><i class="icon-archive"></i> {l s='Rejestr zgód' mod='scm_cookieconsent'}</a>
        </li>
        <li class="{if $scm_active_tab == 'gcm'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=gcm"><i class="icon-google"></i> {l s='Consent Mode v2' mod='scm_cookieconsent'}</a>
        </li>
        <li class="{if $scm_active_tab == 'appearance'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=appearance"><i class="icon-paint-brush"></i> {l s='Wygląd' mod='scm_cookieconsent'}</a>
        </li>
        <li class="{if $scm_active_tab == 'rodo'}active{/if}">
            <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=rodo"><i class="icon-balance-scale"></i> {l s='Pomoc RODO' mod='scm_cookieconsent'}</a>
        </li>
    </ul>

    <div class="scm-tab-content">

    {* ========================================================== *}
    {*  TAB 1 — SETTINGS                                            *}
    {* ========================================================== *}
    {if $scm_active_tab == 'settings'}
    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=settings" class="scm-form panel">
        <div class="panel-heading"><i class="icon-cogs"></i> {l s='Ustawienia ogólne' mod='scm_cookieconsent'}</div>

        <fieldset class="scm-fieldset">
            <legend>{l s='Administrator danych (RODO art. 13)' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Nazwa firmy / administratora' mod='scm_cookieconsent'} <span class="scm-required">*</span></label>
                <div class="col-lg-9">
                    <input type="text" name="SCM_COOKIE_COMPANY_NAME" value="{$scm_config.COMPANY_NAME|escape:'html':'UTF-8'}" class="form-control" required>
                    <p class="help-block">{l s='Pełna nazwa podmiotu odpowiedzialnego za przetwarzanie danych.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Adres siedziby' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">
                    <input type="text" name="SCM_COOKIE_COMPANY_ADDRESS" value="{$scm_config.COMPANY_ADDRESS|escape:'html':'UTF-8'}" class="form-control" placeholder="ul. Przykładowa 1, 00-000 Warszawa">
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='E-mail kontaktowy' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">
                    <input type="email" name="SCM_COOKIE_COMPANY_EMAIL" value="{$scm_config.COMPANY_EMAIL|escape:'html':'UTF-8'}" class="form-control" placeholder="kontakt@example.com">
                    <p class="help-block">{l s='Adres do zgłaszania żądań dotyczących danych osobowych.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='URL polityki prywatności' mod='scm_cookieconsent'} <span class="scm-required">*</span></label>
                <div class="col-lg-9">
                    <input type="text" name="SCM_COOKIE_PRIVACY_URL" value="{$scm_config.PRIVACY_URL|escape:'html':'UTF-8'}" class="form-control" placeholder="https://example.com/polityka-prywatnosci" required>
                </div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Zachowanie banera' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Czas ważności zgody (dni)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-3">
                    <input type="number" name="SCM_COOKIE_EXPIRY_DAYS" value="{$scm_config.EXPIRY_DAYS|intval}" class="form-control" min="1" max="365">
                    <p class="help-block">{l s='Maksymalnie 365 dni (zalecenie UODO: do 12 miesięcy). Po upływie tego czasu baner pojawi się ponownie.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Pozycja banera' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <select name="SCM_COOKIE_POSITION" class="form-control">
                        {foreach from=$scm_position_options key=val item=lbl}
                            <option value="{$val}" {if $scm_config.POSITION == $val}selected{/if}>{$lbl|escape:'html':'UTF-8'}</option>
                        {/foreach}
                    </select>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Pokaż link „Zmień ustawienia cookies” w stopce' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="SCM_COOKIE_SHOW_FOOTER_LINK" id="scm_show_footer_link_on"  value="1" {if $scm_config.SHOW_FOOTER_LINK}checked{/if}>
                        <label for="scm_show_footer_link_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="SCM_COOKIE_SHOW_FOOTER_LINK" id="scm_show_footer_link_off" value="0" {if !$scm_config.SHOW_FOOTER_LINK}checked{/if}>
                        <label for="scm_show_footer_link_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='Tekstowy link na każdej stronie, który otwiera baner z zapisanym wyborem. Na telefonach (poniżej 600 px) zastępuje okrągły przycisk, aby nie zasłaniał przycisków zakupu.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Pokaż przycisk ponownego otwarcia' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="SCM_COOKIE_SHOW_REOPEN" id="scm_show_reopen_on"  value="1" {if $scm_config.SHOW_REOPEN}checked{/if}>
                        <label for="scm_show_reopen_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="SCM_COOKIE_SHOW_REOPEN" id="scm_show_reopen_off" value="0" {if !$scm_config.SHOW_REOPEN}checked{/if}>
                        <label for="scm_show_reopen_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='RODO wymaga, aby wycofanie zgody było równie łatwe jak jej udzielenie — zalecamy pozostawienie włączone.' mod='scm_cookieconsent'}</p>
                </div>
            </div>
        </fieldset>

        <div class="panel-footer">
            <button type="submit" name="submitScmSettings" class="btn btn-primary pull-right">
                <i class="icon-save"></i> {l s='Zapisz ustawienia' mod='scm_cookieconsent'}
            </button>
        </div>
    </form>
    {/if}

    {* ========================================================== *}
    {*  TAB 2 — TEXTS                                               *}
    {* ========================================================== *}
    {if $scm_active_tab == 'texts'}

    {* Multilang text input — one field per installed shop language *}
    {function name=scm_ml_input key='' rows=0}
        {foreach from=$scm_languages item=lang}
        <div class="input-group" style="margin-bottom:5px;">
            <span class="input-group-addon">{$lang.iso_code|upper}</span>
            {if $rows > 0}
                <textarea name="SCM_COOKIE_TXT_{$key}_{$lang.id_lang|intval}" rows="{$rows}" class="form-control">{$scm_texts[$lang.id_lang]["TXT_`$key`"]|escape:'html':'UTF-8'}</textarea>
            {else}
                <input type="text" name="SCM_COOKIE_TXT_{$key}_{$lang.id_lang|intval}" value="{$scm_texts[$lang.id_lang]["TXT_`$key`"]|escape:'html':'UTF-8'}" class="form-control">
            {/if}
        </div>
        {/foreach}
    {/function}

    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=texts" class="scm-form panel">
        <div class="panel-heading"><i class="icon-font"></i> {l s='Teksty wyświetlane w banerze' mod='scm_cookieconsent'}</div>

        <div class="alert alert-info">
            <i class="icon-info-circle"></i>
            {l s='Domyślne teksty są zgodne z wymaganiami RODO i dostarczane w językach: polskim, angielskim, niemieckim i francuskim (inne języki sklepu otrzymują wersję angielską). Modyfikuj je z rozwagą, aby zachować zgodność.' mod='scm_cookieconsent'}
        </div>

        <fieldset class="scm-fieldset">
            <legend>{l s='Nagłówek i wprowadzenie' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Tytuł banera' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='TITLE'}</div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Tekst wprowadzający' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='INTRO' rows=3}</div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Tytuł ekranu ustawień' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='SETTINGS_TITLE'}</div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Wprowadzenie na ekranie ustawień' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='SETTINGS_INTRO' rows=3}</div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Etykiety przycisków' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Akceptuj wszystkie' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='BTN_ACCEPT'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Odrzuć opcjonalne' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='BTN_REJECT'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Zapisz wybór' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='BTN_SAVE'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Ustawienia cookies (przycisk na pierwszym ekranie)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='BTN_SETTINGS'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Wróć (przycisk na ekranie ustawień)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='BTN_BACK'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Zamknij (etykieta dostępności)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='CLOSE'}</div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Stany przełączników' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Zawsze aktywne (wymagane)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='ALWAYS_ON'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Włączone' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='ENABLED'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Wyłączone' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='DISABLED'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Etykieta widżetu ponownego otwarcia' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='REOPEN'}</div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Pozostałe etykiety' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Link do polityki prywatności' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='PRIVACY_LINK'}</div>
            </div>
            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Etykieta "Administrator danych"' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">{scm_ml_input key='CONTROLLER'}</div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Stopka prawna (RODO)' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Treść stopki prawnej' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">
                    {scm_ml_input key='LEGAL' rows=5}
                    <p class="help-block">{l s='Powinna zawierać: podstawę prawną (art. 6 ust. 1 lit. a RODO), prawa osoby (dostęp, sprostowanie, usunięcie, sprzeciw), prawo wycofania zgody oraz prawo skargi do organu nadzorczego.' mod='scm_cookieconsent'}</p>
                </div>
            </div>
        </fieldset>

        <div class="panel-footer">
            <button type="submit" name="submitScmTexts" class="btn btn-primary pull-right">
                <i class="icon-save"></i> {l s='Zapisz teksty' mod='scm_cookieconsent'}
            </button>
        </div>
    </form>
    {/if}

    {* ========================================================== *}
    {*  TAB 3 — CATEGORIES                                          *}
    {* ========================================================== *}
    {if $scm_active_tab == 'categories'}

        {* --- existing categories --- *}
        <div class="panel">
            <div class="panel-heading"><i class="icon-list"></i> {l s='Kategorie plików cookie' mod='scm_cookieconsent'}</div>

            <div class="scm-table-toolbar">
                <div class="scm-toolbar-group">
                    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories" class="scm-inline-form"
                          onsubmit="return confirm('{l s='Włączyć wszystkie kategorie?' mod='scm_cookieconsent' js=1}');">
                        <input type="hidden" name="scm_bulk_enable" value="1">
                        <button type="submit" class="btn btn-success btn-sm"><i class="icon-check"></i> {l s='Włącz wszystkie' mod='scm_cookieconsent'}</button>
                    </form>
                    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories" class="scm-inline-form"
                          onsubmit="return confirm('{l s='Wyłączyć wszystkie kategorie opcjonalne? Kategorie wymagane pozostaną aktywne.' mod='scm_cookieconsent' js=1}');">
                        <input type="hidden" name="scm_bulk_disable" value="1">
                        <button type="submit" class="btn btn-warning btn-sm"><i class="icon-ban"></i> {l s='Wyłącz wszystkie (oprócz wymaganych)' mod='scm_cookieconsent'}</button>
                    </form>
                </div>
                <div class="scm-toolbar-group">
                    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories" class="scm-inline-form"
                          onsubmit="return confirm('{l s='Załadować brakujące kategorie domyślne (Niezbędne, Funkcjonalne, Analityczne, Marketingowe, Personalizacja)? Twoje istniejące kategorie nie zostaną zmienione.' mod='scm_cookieconsent' js=1}');">
                        <input type="hidden" name="scm_reseed_defaults" value="1">
                        <button type="submit" class="btn btn-default btn-sm"><i class="icon-magic"></i> {l s='Załaduj typowe cookies' mod='scm_cookieconsent'}</button>
                    </form>
                    <a href="#scm-add-category-form" class="btn btn-primary btn-sm">
                        <i class="icon-plus"></i> {l s='Nowa kategoria' mod='scm_cookieconsent'}
                    </a>
                </div>
            </div>

            <div class="table-responsive">
                <table class="table scm-categories-table">
                    <thead>
                        <tr>
                            <th style="width:50px;">{l s='Poz.' mod='scm_cookieconsent'}</th>
                            <th>{l s='Nazwa' mod='scm_cookieconsent'}</th>
                            <th>{l s='Opis' mod='scm_cookieconsent'}</th>
                            <th>{l s='Wzorce cookies' mod='scm_cookieconsent'}</th>
                            <th>{l s='Zdarzenie Consent Mode' mod='scm_cookieconsent'}</th>
                            <th style="width:90px;">{l s='Wymagana' mod='scm_cookieconsent'}</th>
                            <th style="width:90px;">{l s='Aktywna' mod='scm_cookieconsent'}</th>
                            <th style="width:140px;">{l s='Akcje' mod='scm_cookieconsent'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {foreach from=$scm_categories item=cat}
                            <tr>
                                <td><span class="scm-position-badge">{$cat.position|intval}</span></td>
                                <td><strong>{$cat.name|escape:'html':'UTF-8'}</strong></td>
                                <td class="scm-desc-cell">{$cat.description|escape:'html':'UTF-8'|truncate:90}</td>
                                <td><code class="scm-code">{$cat.cookie_names|escape:'html':'UTF-8'}</code></td>
                                <td>
                                    {if $cat.gtm_event}<code class="scm-code-gtm">{$cat.gtm_event|escape:'html':'UTF-8'}</code>
                                    {else}<span class="text-muted">—</span>{/if}
                                </td>
                                <td>
                                    {if $cat.is_required}
                                        <span class="scm-badge scm-badge-warning"><i class="icon-lock"></i> {l s='TAK' mod='scm_cookieconsent'}</span>
                                    {else}
                                        <span class="scm-badge scm-badge-default">{l s='NIE' mod='scm_cookieconsent'}</span>
                                    {/if}
                                </td>
                                <td>
                                    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories" class="scm-inline-form">
                                        <input type="hidden" name="scm_toggle_active" value="{$cat.id_category|intval}">
                                        <button type="submit" class="scm-active-toggle">
                                        {if $cat.active}
                                            <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='Aktywna' mod='scm_cookieconsent'}</span>
                                        {else}
                                            <span class="scm-badge scm-badge-default"><i class="icon-times"></i> {l s='Wyłączona' mod='scm_cookieconsent'}</span>
                                        {/if}
                                    </button>
                                    </form>
                                </td>
                                <td>
                                    <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories&scm_edit_category={$cat.id_category|intval}" class="btn btn-default btn-xs" title="{l s='Edytuj' mod='scm_cookieconsent'}">
                                        <i class="icon-pencil"></i>
                                    </a>
                                    {if !$cat.is_required}
                                        <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories" class="scm-inline-form"
                                              onsubmit="return confirm('{l s='Czy na pewno usunąć tę kategorię?' mod='scm_cookieconsent' js=1}');">
                                            <input type="hidden" name="scm_delete_category" value="{$cat.id_category|intval}">
                                            <button type="submit" class="btn btn-danger btn-xs" title="{l s='Usuń' mod='scm_cookieconsent'}">
                                                <i class="icon-trash"></i>
                                            </button>
                                        </form>
                                    {else}
                                        <span class="btn btn-default btn-xs disabled" title="{l s='Nie można usunąć kategorii wymaganej' mod='scm_cookieconsent'}">
                                            <i class="icon-trash"></i>
                                        </span>
                                    {/if}
                                </td>
                            </tr>
                        {/foreach}
                    </tbody>
                </table>
            </div>
        </div>

        {* --- add / edit form --- *}
        {if $scm_edit_category}
            {assign var=editing value=true}
            {assign var=cv value=$scm_edit_category}
        {else}
            {assign var=editing value=false}
            {assign var=cv value=['name'=>'','description'=>'','cookie_names'=>'','gtm_event'=>'','position'=>10,'is_required'=>0,'active'=>1]}
        {/if}

        <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories" class="scm-form panel" id="scm-add-category-form">
            <div class="panel-heading">
                {if $editing}
                    <i class="icon-pencil"></i> {l s='Edytuj kategorię' mod='scm_cookieconsent'} #{$scm_edit_id|intval}
                {else}
                    <i class="icon-plus"></i> {l s='Dodaj nową kategorię' mod='scm_cookieconsent'}
                {/if}
            </div>

            {if $editing}<input type="hidden" name="id_category" value="{$scm_edit_id|intval}">{/if}

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Nazwa kategorii' mod='scm_cookieconsent'} <span class="scm-required">*</span></label>
                <div class="col-lg-9">
                    {foreach from=$scm_languages item=lang}
                    <div class="input-group" style="margin-bottom:5px;">
                        <span class="input-group-addon">{$lang.iso_code|upper}</span>
                        <input type="text" name="cat_name_{$lang.id_lang|intval}"
                               value="{if isset($cv.trans[$lang.id_lang])}{$cv.trans[$lang.id_lang].name|escape:'html':'UTF-8'}{elseif $lang.id_lang == $scm_default_lang}{$cv.name|escape:'html':'UTF-8'}{/if}"
                               class="form-control" {if $lang.id_lang == $scm_default_lang}required{/if}>
                    </div>
                    {/foreach}
                    <p class="help-block">{l s='Pole w języku domyślnym jest wymagane. Puste tłumaczenia przejmą wartość z języka domyślnego.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Opis' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">
                    {foreach from=$scm_languages item=lang}
                    <div class="input-group" style="margin-bottom:5px;">
                        <span class="input-group-addon">{$lang.iso_code|upper}</span>
                        <textarea name="cat_description_{$lang.id_lang|intval}" rows="2" class="form-control">{if isset($cv.trans[$lang.id_lang])}{$cv.trans[$lang.id_lang].description|escape:'html':'UTF-8'}{elseif $lang.id_lang == $scm_default_lang}{$cv.description|escape:'html':'UTF-8'}{/if}</textarea>
                    </div>
                    {/foreach}
                    <p class="help-block">{l s='Wyjaśnij użytkownikowi w prosty sposób, do czego służą te pliki cookie.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Wzorce nazw cookies' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">
                    <input type="text" name="cat_cookie_names" value="{$cv.cookie_names|escape:'html':'UTF-8'}" class="form-control" placeholder="_ga, _ga_*, _gid">
                    <p class="help-block">{l s='Lista oddzielona przecinkami. Obsługuje wildcard "*". Przy odrzuceniu kategorii pasujące cookies zostaną usunięte z przeglądarki.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Sygnały Google Consent Mode v2' mod='scm_cookieconsent'}</label>
                <div class="col-lg-9">
                    <input type="text" name="cat_gtm_event" value="{$cv.gtm_event|escape:'html':'UTF-8'}" class="form-control" placeholder="ad_storage, ad_user_data, ad_personalization" list="scm-gtm-events">
                    <datalist id="scm-gtm-events">
                        <option value="analytics_storage">
                        <option value="ad_storage">
                        <option value="ad_user_data">
                        <option value="ad_personalization">
                        <option value="ad_storage, ad_user_data, ad_personalization">
                        <option value="functionality_storage">
                        <option value="personalization_storage">
                        <option value="security_storage">
                    </datalist>
                    <p class="help-block">
                        {l s='Jeden lub więcej sygnałów Consent Mode v2 oddzielonych przecinkami. Przykład dla kategorii marketingowej:' mod='scm_cookieconsent'}
                        <code>ad_storage, ad_user_data, ad_personalization</code>.
                        {l s='Zostaw puste dla kategorii niezwiązanych z Google.' mod='scm_cookieconsent'}
                    </p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Pozycja na liście' mod='scm_cookieconsent'}</label>
                <div class="col-lg-3"><input type="number" name="cat_position" value="{$cv.position|intval}" class="form-control" min="0"></div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Wymagana' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="cat_is_required" id="cat_req_on"  value="1" {if $cv.is_required}checked{/if}>
                        <label for="cat_req_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="cat_is_required" id="cat_req_off" value="0" {if !$cv.is_required}checked{/if}>
                        <label for="cat_req_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='Kategorie wymagane nie mogą być wyłączone przez użytkownika (np. cookies sesji).' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Aktywna' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="cat_active" id="cat_active_on"  value="1" {if $cv.active}checked{/if}>
                        <label for="cat_active_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="cat_active" id="cat_active_off" value="0" {if !$cv.active}checked{/if}>
                        <label for="cat_active_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                </div>
            </div>

            <div class="panel-footer">
                {if $editing}
                    <a href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=categories" class="btn btn-default">
                        <i class="icon-arrow-left"></i> {l s='Anuluj' mod='scm_cookieconsent'}
                    </a>
                    <button type="submit" name="submitScmEditCategory" class="btn btn-primary pull-right">
                        <i class="icon-save"></i> {l s='Zapisz zmiany' mod='scm_cookieconsent'}
                    </button>
                {else}
                    <button type="submit" name="submitScmAddCategory" class="btn btn-primary pull-right">
                        <i class="icon-plus"></i> {l s='Dodaj kategorię' mod='scm_cookieconsent'}
                    </button>
                {/if}
            </div>
        </form>
    {/if}

    {* ========================================================== *}
    {*  TAB — INTEGRATIONS (Google / Meta)                          *}
    {* ========================================================== *}
    {if $scm_active_tab == 'integrations'}

    {* --- basic mode: what this module gates and what it cannot --- *}
    <div class="alert alert-info scm-basic-mode-note">
        <strong>{l s='Tryb podstawowy Consent Mode.' mod='scm_cookieconsent'}</strong>
        {l s='Moduł nie ładuje żadnego tagu Google ani Meta przed zgodą: skrypt gtag.js lub kontener GTM jest pobierany dopiero po wyrażeniu zgody na odpowiednią kategorię. Dotyczy to wyłącznie skryptów drukowanych przez ten moduł. Kontener lub tag Google dodany przez inny moduł (np. zewnętrzny moduł GTM) nie jest przez niego blokowany przed zgodą — wyłącz ładowanie w tamtym module albo skonfiguruj go tak, aby czekał na zdarzenie scm_consent_update.' mod='scm_cookieconsent'}
    </div>
    <div class="alert alert-warning scm-basic-mode-note">
        <strong>{l s='Lista kontrolna dla kontenera GTM.' mod='scm_cookieconsent'}</strong>
        {l s='Moduł może zagwarantować tylko, że kontener nie zostanie pobrany bez zgody. Po zgodzie wyłącznie na analitykę kontener i tak się załaduje, a tagi w jego wnętrzu (Google Ads, remarketing) mogą wysłać zapytanie bez ciasteczek, jeśli nie wymagają zgody. W każdym takim tagu ustaw w GTM „Advanced Settings → Consent Settings → Require additional consent” na ad_storage (oraz ad_user_data i ad_personalization dla Google Ads), a tag GA4 na analytics_storage.' mod='scm_cookieconsent'}
    </div>

    {* --- status overview --- *}
    <div class="panel">
        <div class="panel-heading"><i class="icon-dashboard"></i> {l s='Status integracji' mod='scm_cookieconsent'}</div>
        <table class="table" style="margin:0;">
            <tbody>
                <tr>
                    <td style="width:240px;"><strong>Google Tag Manager</strong></td>
                    <td>
                        {if $scm_config.GTM_ID}
                            <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='Aktywny' mod='scm_cookieconsent'}</span>
                            <code class="scm-code">{$scm_config.GTM_ID|escape:'html':'UTF-8'}</code>
                        {else}
                            <span class="scm-badge scm-badge-default">{l s='Nieskonfigurowany' mod='scm_cookieconsent'}</span>
                        {/if}
                    </td>
                </tr>
                <tr>
                    <td><strong>Google Analytics 4</strong></td>
                    <td>
                        {if $scm_config.GA4_ID}
                            <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='Aktywny' mod='scm_cookieconsent'}</span>
                            <code class="scm-code">{$scm_config.GA4_ID|escape:'html':'UTF-8'}</code>
                        {else}
                            <span class="scm-badge scm-badge-default">{l s='Nieskonfigurowany' mod='scm_cookieconsent'}</span>
                        {/if}
                    </td>
                </tr>
                <tr>
                    <td><strong>Google Ads</strong></td>
                    <td>
                        {if $scm_config.ADS_ID}
                            <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='Aktywny' mod='scm_cookieconsent'}</span>
                            <code class="scm-code">{$scm_config.ADS_ID|escape:'html':'UTF-8'}</code>
                            <br>
                            {if $scm_config.ADS_CONVERSION_LABEL && (!$scm_config.GTM_ID || $scm_config.ADS_FORCE_DIRECT)}
                                <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='Konwersje: wysyłane przez moduł' mod='scm_cookieconsent'}</span>
                                <code class="scm-code">{$scm_config.ADS_ID|escape:'html':'UTF-8'}/{$scm_config.ADS_CONVERSION_LABEL|escape:'html':'UTF-8'}</code>
                            {elseif $scm_config.GTM_ID && !$scm_config.ADS_FORCE_DIRECT}
                                <span class="scm-badge scm-badge-default">{l s='Konwersje: oczekiwane z kontenera GTM' mod='scm_cookieconsent'}</span>
                                <small class="text-muted">{l s='(skonfiguruj tag konwersji w GTM — patrz instrukcja GTM, krok 3)' mod='scm_cookieconsent'}</small>
                                {if $scm_config.ADS_CONVERSION_LABEL}
                                    <code class="scm-code">{$scm_config.ADS_ID|escape:'html':'UTF-8'}/{$scm_config.ADS_CONVERSION_LABEL|escape:'html':'UTF-8'}</code>
                                {/if}
                            {else}
                                <span class="scm-badge scm-badge-warning"><i class="icon-warning-sign"></i> {l s='Brak etykiety konwersji' mod='scm_cookieconsent'}</span>
                            {/if}
                            <div id="scm-status-ads-checkout">
                                {l s='Rozpoczęcie zakupu:' mod='scm_cookieconsent'}
                                {if $scm_config.ADS_CHECKOUT_LABEL && (!$scm_config.GTM_ID || $scm_config.ADS_FORCE_DIRECT)}
                                    <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='wysyłane przez moduł' mod='scm_cookieconsent'}</span>
                                    <code class="scm-code">{$scm_config.ADS_ID|escape:'html':'UTF-8'}/{$scm_config.ADS_CHECKOUT_LABEL|escape:'html':'UTF-8'}</code>
                                {elseif $scm_config.ADS_CHECKOUT_LABEL}
                                    <span class="scm-badge scm-badge-default">{l s='oczekiwane z kontenera GTM' mod='scm_cookieconsent'}</span>
                                    <small class="text-muted">{l s='(wyzwalacz: zdarzenie begin_checkout)' mod='scm_cookieconsent'}</small>
                                    <code class="scm-code">{$scm_config.ADS_ID|escape:'html':'UTF-8'}/{$scm_config.ADS_CHECKOUT_LABEL|escape:'html':'UTF-8'}</code>
                                {else}
                                    <span class="scm-badge scm-badge-default">{l s='wyłączone' mod='scm_cookieconsent'}</span>
                                {/if}
                            </div>
                            <div id="scm-status-ads-paid">
                                {l s='Płatność zakończona:' mod='scm_cookieconsent'}
                                {if $scm_config.ADS_PAID_LABEL && (!$scm_config.GTM_ID || $scm_config.ADS_FORCE_DIRECT)}
                                    <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='wysyłane przez moduł' mod='scm_cookieconsent'}</span>
                                    <code class="scm-code">{$scm_config.ADS_ID|escape:'html':'UTF-8'}/{$scm_config.ADS_PAID_LABEL|escape:'html':'UTF-8'}</code>
                                {elseif $scm_config.ADS_PAID_LABEL}
                                    <span class="scm-badge scm-badge-default">{l s='wymaga wysyłki bezpośredniej' mod='scm_cookieconsent'}</span>
                                    <small class="text-muted">{l s='(włącz bezpośrednie wysyłanie konwersji, gdy używasz GTM)' mod='scm_cookieconsent'}</small>
                                    <code class="scm-code">{$scm_config.ADS_ID|escape:'html':'UTF-8'}/{$scm_config.ADS_PAID_LABEL|escape:'html':'UTF-8'}</code>
                                {else}
                                    <span class="scm-badge scm-badge-default">{l s='wyłączone' mod='scm_cookieconsent'}</span>
                                {/if}
                            </div>
                        {else}
                            <span class="scm-badge scm-badge-default">{l s='Nieskonfigurowany' mod='scm_cookieconsent'}</span>
                        {/if}
                    </td>
                </tr>
                <tr>
                    <td><strong>Meta Pixel (Facebook / Instagram)</strong></td>
                    <td>
                        {if $scm_config.META_PIXEL_ID}
                            <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='Aktywny' mod='scm_cookieconsent'}</span>
                            <code class="scm-code">{$scm_config.META_PIXEL_ID|escape:'html':'UTF-8'}</code>
                        {else}
                            <span class="scm-badge scm-badge-default">{l s='Nieskonfigurowany' mod='scm_cookieconsent'}</span>
                        {/if}
                    </td>
                </tr>
                <tr>
                    <td><strong>Microsoft Clarity</strong></td>
                    <td>
                        {if $scm_config.CLARITY_ID}
                            <span class="scm-badge scm-badge-success"><i class="icon-check"></i> {l s='Aktywny' mod='scm_cookieconsent'}</span>
                            <code class="scm-code">{$scm_config.CLARITY_ID|escape:'html':'UTF-8'}</code>
                        {else}
                            <span class="scm-badge scm-badge-default">{l s='Nieskonfigurowany' mod='scm_cookieconsent'}</span>
                        {/if}
                    </td>
                </tr>
            </tbody>
        </table>

        {if ($scm_config.GTM_ID || $scm_config.GA4_ID || $scm_config.ADS_ID) && !$scm_config.GCM_ENABLED}
        <div class="alert alert-warning">
            <i class="icon-warning"></i>
            {l s='Google Consent Mode v2 jest WYŁĄCZONY — tagi Google nie będą ładowane, ponieważ bez sygnałów consent ich uruchomienie naruszałoby RODO. Włącz Consent Mode v2 w zakładce obok.' mod='scm_cookieconsent'}
        </div>
        {/if}
    </div>

    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=integrations" class="scm-form panel">
        <div class="panel-heading"><i class="icon-plug"></i> {l s='Konfiguracja tagów' mod='scm_cookieconsent'}</div>

        <div class="alert alert-info">
            <i class="icon-info-circle"></i>
            {l s='Moduł sam wstrzykuje poniższe tagi we właściwej kolejności (po sygnale consent default). NIE dodawaj tych samych tagów ręcznie w szablonie ani w innym module — grozi to podwójnym zliczaniem. Pozostaw pole puste, aby wyłączyć integrację.' mod='scm_cookieconsent'}
        </div>

        <fieldset class="scm-fieldset">
            <legend>{l s='Google — statystyki i reklamy' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Google Tag Manager — ID kontenera' mod='scm_cookieconsent'}</label>
                <div class="col-lg-4">
                    <input type="text" name="SCM_COOKIE_GTM_ID" value="{$scm_config.GTM_ID|escape:'html':'UTF-8'}" class="form-control" placeholder="GTM-XXXXXXX" pattern="GTM-[A-Za-z0-9]{literal}{4,10}{/literal}">
                    <p class="help-block">{l s='Zalecany wariant — wszystkie tagi (GA4, Ads, Meta) zarządzasz w GTM, a moduł dostarcza sygnały consent. Snippet GTM zostanie wstrzyknięty automatycznie PO consent default.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Google Analytics 4 — Measurement ID' mod='scm_cookieconsent'}</label>
                <div class="col-lg-4">
                    <input type="text" name="SCM_COOKIE_GA4_ID" value="{$scm_config.GA4_ID|escape:'html':'UTF-8'}" class="form-control" placeholder="G-XXXXXXXXXX" pattern="G-[A-Za-z0-9]{literal}{4,14}{/literal}">
                    <p class="help-block">{l s='Bezpośrednia integracja gtag.js — użyj, jeżeli NIE korzystasz z GTM. GA4 uruchomi się w trybie Consent Mode (bez cookies do czasu zgody na kategorię analityczną).' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Google Ads — ID konwersji' mod='scm_cookieconsent'}</label>
                <div class="col-lg-4">
                    <input type="text" name="SCM_COOKIE_ADS_ID" value="{$scm_config.ADS_ID|escape:'html':'UTF-8'}" class="form-control" placeholder="AW-XXXXXXXXX" pattern="AW-[0-9]{literal}{6,12}{/literal}">
                    <p class="help-block">{l s='Tag konwersji / remarketingu Google Ads (gtag.js). Sygnały ad_storage, ad_user_data i ad_personalization są przekazywane automatycznie; przy odmowie działa modelowanie konwersji + url_passthrough.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Google Ads — etykieta konwersji (zakup)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-4">
                    <input type="text" name="SCM_COOKIE_ADS_CONVERSION_LABEL" value="{$scm_config.ADS_CONVERSION_LABEL|escape:'html':'UTF-8'}" class="form-control" placeholder="np. AbCdEfGh_123" pattern="[A-Za-z0-9_\-]{literal}{4,40}{/literal}">
                    <p class="help-block">{l s='Etykieta konwersji zakupu z Google Ads (Cele → Konwersje → tag → fragment zdarzenia): w send_to: \'AW-123456789/AbCdEfGh_123\' wpisz tylko część po ukośniku. Wielkość liter ma znaczenie. Bez etykiety moduł nie wyśle zdarzenia konwersji.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Google Ads — etykieta konwersji (rozpoczęcie zakupu)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-4">
                    <input type="text" id="scm-ads-checkout-label" name="SCM_COOKIE_ADS_CHECKOUT_LABEL" value="{$scm_config.ADS_CHECKOUT_LABEL|escape:'html':'UTF-8'}" class="form-control" placeholder="np. AbCdEfGh_123" pattern="[A-Za-z0-9_\-]{literal}{4,40}{/literal}">
                    <p class="help-block">{l s='Opcjonalna. Konwersja wysyłana raz na koszyk przy rozpoczęciu zakupu (begin_checkout), jak etykieta zakupu — wpisz tylko część po ukośniku z send_to. Zalecamy osobną akcję konwersji w Google Ads ustawioną jako Dodatkowa (Secondary), aby optymalizacja stawek nadal opierała się na zakupach. Puste pole wyłącza tę konwersję.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Google Ads — etykieta konwersji (płatność zakończona)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-4">
                    <input type="text" id="scm-ads-paid-label" name="SCM_COOKIE_ADS_PAID_LABEL" value="{$scm_config.ADS_PAID_LABEL|escape:'html':'UTF-8'}" class="form-control" placeholder="np. AbCdEfGh_123" pattern="[A-Za-z0-9_\-]{literal}{4,40}{/literal}">
                    <p class="help-block">{l s='Opcjonalna. Konwersja wysyłana raz na zamówienie dopiero wtedy, gdy zamówienie jest opłacone (stan zamówienia z flagą „opłacone”) — do 3 minut po powrocie klienta na stronę potwierdzenia. Wpisz tylko część po ukośniku z send_to. Ustaw tę akcję w Google Ads jako Główną (Primary), a akcje zakupu i rozpoczęcia zakupu jako Dodatkowe (Secondary), inaczej jedno zamówienie policzy się kilka razy w optymalizacji stawek. Puste pole wyłącza tę konwersję.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Konwersje Google Ads bezpośrednio z modułu (także przy GTM)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="SCM_COOKIE_ADS_FORCE_DIRECT" id="ads_force_on"  value="1" {if $scm_config.ADS_FORCE_DIRECT}checked{/if}>
                        <label for="ads_force_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="SCM_COOKIE_ADS_FORCE_DIRECT" id="ads_force_off" value="0" {if !$scm_config.ADS_FORCE_DIRECT}checked{/if}>
                        <label for="ads_force_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='Domyślnie przy skonfigurowanym GTM to kontener jest właścicielem tagów Google Ads (tag konwersji ustawiasz w GTM, wyzwalacz: zdarzenie purchase). Włącz, jeśli moduł ma sam załadować tag Google Ads (gtag.js) obok GTM i wysyłać konwersje — wtedy USUŃ tagi konwersji (zakup, rozpoczęcie zakupu oraz płatność zakończona) z kontenera, inaczej konwersje będą liczone podwójnie. Bez GTM moduł zawsze wysyła konwersje sam.' mod='scm_cookieconsent'}</p>
                </div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Meta (Facebook / Instagram)' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Meta Pixel — ID' mod='scm_cookieconsent'}</label>
                <div class="col-lg-4">
                    <input type="text" name="SCM_COOKIE_META_PIXEL_ID" value="{$scm_config.META_PIXEL_ID|escape:'html':'UTF-8'}" class="form-control" placeholder="np. 1234567890123456" pattern="[0-9]{literal}{5,20}{/literal}">
                    <p class="help-block">
                        {l s='Skrypt Meta Pixel NIE jest ładowany, dopóki użytkownik nie zaakceptuje kategorii marketingowej (sygnał ad_storage) — żadne żądanie nie opuszcza przeglądarki przed zgodą (wymóg UODO / EROD 5/2020). Po zgodzie pixel startuje natychmiast, bez przeładowania strony; po wycofaniu zgody wywoływane jest fbq("consent","revoke"), a cookies _fbp/_fbc są usuwane.' mod='scm_cookieconsent'}
                    </p>
                </div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Microsoft Clarity' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Microsoft Clarity — ID projektu' mod='scm_cookieconsent'}</label>
                <div class="col-lg-4">
                    <input type="text" name="SCM_COOKIE_CLARITY_ID" value="{$scm_config.CLARITY_ID|escape:'html':'UTF-8'}" class="form-control" placeholder="np. 3t0wlogvdz" pattern="\s*[A-Za-z0-9]{literal}{8,12}{/literal}\s*">
                    <p class="help-block">
                        {l s='8–12 małych liter i cyfr (z adresu clarity.ms/tag/… w panelu Clarity). Clarity NIE jest ładowane, dopóki użytkownik nie zaakceptuje kategorii analitycznej (analytics_storage); po wycofaniu zgody moduł zatrzymuje Clarity (bez wznowienia w trybie bez cookies) i usuwa cookies _clck/_clsk. Na stronach konta i zamówienia treść jest maskowana. Pusta wartość wyłącza integrację.' mod='scm_cookieconsent'}
                    </p>
                </div>
            </div>
        </fieldset>

        <div class="panel-footer">
            <button type="submit" name="submitScmIntegrations" class="btn btn-primary pull-right">
                <i class="icon-save"></i> {l s='Zapisz integracje' mod='scm_cookieconsent'}
            </button>
        </div>
    </form>

    <div class="panel">
        <div class="panel-heading"><i class="icon-question-circle"></i> {l s='Jak to działa' mod='scm_cookieconsent'}</div>
        <div class="scm-rodo-card">
            <ul>
                <li>{l s='Kolejność w <head>: 1) consent default (wszystkie 7 sygnałów GCM v2) → 2) GTM / gtag.js → 3) konsent-gated loader Meta Pixel.' mod='scm_cookieconsent'}</li>
                <li>{l s='Tagi Google mogą ładować się od razu — Consent Mode gwarantuje, że przed zgodą nie zapisują cookies i wysyłają wyłącznie anonimowe pingi (modelowanie).' mod='scm_cookieconsent'}</li>
                <li>{l s='Po każdej zmianie zgody moduł wysyła zdarzenie dataLayer "scm_consent_update" — użyj go w GTM jako wyzwalacza dla tagów wymagających zgody.' mod='scm_cookieconsent'}</li>
                <li>{l s='Moduł celowo nie dodaje iframe <noscript> GTM: bez JavaScript nie można wyrazić zgody, więc taki iframe działałby bez podstawy prawnej.' mod='scm_cookieconsent'}</li>
                <li>{l s='Powiązanie z kategoriami: Analityczne → analytics_storage (GA4), Marketingowe → ad_storage + ad_user_data + ad_personalization (Google Ads, Meta Pixel).' mod='scm_cookieconsent'}</li>
                <li>{l s='Konwersje Google Ads: w trybie bezpośrednim (bez GTM) moduł wysyła na stronie potwierdzenia zamówienia zdarzenie conversion z send_to \'AW-ID/ETYKIETA\', wartością, walutą i numerem zamówienia, a zdarzenia e-commerce GA4 (view_item, add_to_cart, begin_checkout, purchase) trafiają do gtag.js jako gtag(\'event\'). Przy GTM moduł nadal publikuje je w dataLayer bez zmian.' mod='scm_cookieconsent'}</li>
                <li>{l s='Zdarzenia GA4: listy produktów (view_item_list, select_item), karta produktu (view_item, także po zmianie kombinacji), koszyk, kroki zamówienia (begin_checkout, add_shipping_info z nazwą przewoźnika, add_payment_info z modułem płatności), zakup z kodami rabatowymi oraz logowanie, rejestracja i wyszukiwanie. Zdarzenie add_shipping_info wymaga standardowego procesu zamówienia PrestaShop — moduły typu one-page-checkout mogą go nie obsługiwać.' mod='scm_cookieconsent'}</li>
                <li>{l s='Zdarzenia błędów i zachowania: cart_error, voucher_rejected, form_error, shop_error, rage_click, dead_click, scroll_depth, form_abandon, search_no_results, filter_no_results oraz view_out_of_stock. Zdarzenia rage_click, dead_click, scroll_depth i form_abandon działają tylko po zgodzie na kategorię analityczną. Moduł nie wysyła w nich wartości wpisywanych w formularzach.' mod='scm_cookieconsent'}</li>
                <li>{l s='Zdarzenia zaangażowania: generate_lead (formularz kontaktowy i zapis do newslettera), contact_click, outbound_click, document_download, select_content, share oraz add_to_wishlist (wymaga modułu blockwishlist 4.x lub nowszego).' mod='scm_cookieconsent'}</li>
                <li>{l s='Moduł blokuje podwójne liczenie: zdarzenia są wysyłane w jednym trybie (GTM albo gtag.js), a zakup jest raportowany najwyżej raz na zamówienie w sesji.' mod='scm_cookieconsent'}</li>
            </ul>
        </div>
    </div>
    {/if}

    {* ========================================================== *}
    {*  TAB — GOOGLE CONSENT MODE v2                                *}
    {* ========================================================== *}
    {if $scm_active_tab == 'gcm'}
    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=gcm" class="scm-form panel">
        <div class="panel-heading"><i class="icon-google"></i> {l s='Google Consent Mode v2' mod='scm_cookieconsent'}</div>

        <div class="alert alert-info">
            <strong><i class="icon-info-circle"></i> {l s='Pełna zgodność z GCM v2' mod='scm_cookieconsent'}</strong><br>
            {l s='Moduł emituje wszystkie 7 sygnałów Consent Mode v2 (ad_storage, ad_user_data, ad_personalization, analytics_storage, functionality_storage, personalization_storage, security_storage) w sekcji <head> ZANIM załaduje się GTM / gtag.js. WAŻNE: skonfiguruj swój Google Tag Manager tak, aby ładował się PO tym module.' mod='scm_cookieconsent'}
        </div>

        <fieldset class="scm-fieldset">
            <legend>{l s='Status integracji' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Włącz Google Consent Mode v2' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="SCM_COOKIE_GCM_ENABLED" id="gcm_on"  value="1" {if $scm_config.GCM_ENABLED}checked{/if}>
                        <label for="gcm_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="SCM_COOKIE_GCM_ENABLED" id="gcm_off" value="0" {if !$scm_config.GCM_ENABLED}checked{/if}>
                        <label for="gcm_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='Po wyłączeniu sygnały consent nie są emitowane — moduł działa tylko jako baner zarządzający cookies.' mod='scm_cookieconsent'}</p>
                </div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Parametry zaawansowane' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='wait_for_update (ms)' mod='scm_cookieconsent'}</label>
                <div class="col-lg-3">
                    <input type="number" name="SCM_COOKIE_GCM_WAIT_MS" value="{$scm_config.GCM_WAIT_MS|intval}" class="form-control" min="0" max="10000" step="50">
                    <p class="help-block">{l s='Czas, przez jaki Google wstrzymuje wysyłkę danych w oczekiwaniu na sygnał update. Zalecane: 500 ms.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='url_passthrough' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="SCM_COOKIE_GCM_URL_PASSTHROUGH" id="gcm_url_on"  value="1" {if $scm_config.GCM_URL_PASSTHROUGH}checked{/if}>
                        <label for="gcm_url_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="SCM_COOKIE_GCM_URL_PASSTHROUGH" id="gcm_url_off" value="0" {if !$scm_config.GCM_URL_PASSTHROUGH}checked{/if}>
                        <label for="gcm_url_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='Przekazuje identyfikatory kliknięć (gclid, dclid) przez URL gdy cookies są odrzucone — pozwala mierzyć konwersje bez cookies.' mod='scm_cookieconsent'}</p>
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='ads_data_redaction' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="SCM_COOKIE_GCM_ADS_REDACTION" id="gcm_red_on"  value="1" {if $scm_config.GCM_ADS_REDACTION}checked{/if}>
                        <label for="gcm_red_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="SCM_COOKIE_GCM_ADS_REDACTION" id="gcm_red_off" value="0" {if !$scm_config.GCM_ADS_REDACTION}checked{/if}>
                        <label for="gcm_red_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='Gdy ad_storage=denied, Google redaguje identyfikatory z requestów reklamowych. Wymagane dla zgodności RODO.' mod='scm_cookieconsent'}</p>
                    {if $scm_config.GCM_COOKIELESS}
                    <p class="help-block" id="scm-redaction-cookieless-note">{l s='Ta ochrona nie jest stosowana, dopóki włączony jest pomiar bez plików cookie po dokonaniu wyboru.' mod='scm_cookieconsent'}</p>
                    {/if}
                </div>
            </div>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='security_storage = granted domyślnie' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="SCM_COOKIE_GCM_SECURITY_GRANTED" id="gcm_sec_on"  value="1" {if $scm_config.GCM_SECURITY_GRANTED}checked{/if}>
                        <label for="gcm_sec_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="SCM_COOKIE_GCM_SECURITY_GRANTED" id="gcm_sec_off" value="0" {if !$scm_config.GCM_SECURITY_GRANTED}checked{/if}>
                        <label for="gcm_sec_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='Cookies bezpieczeństwa (np. anty-fraud, reCAPTCHA) są zwykle dozwolone domyślnie na podstawie art. 6 ust. 1 lit. f RODO (uzasadniony interes).' mod='scm_cookieconsent'}</p>
                </div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Pomiar bez plików cookie' mod='scm_cookieconsent'}</legend>

            <div class="form-group">
                <label class="control-label col-lg-3">{l s='Pomiar bez plików cookie po dokonaniu wyboru' mod='scm_cookieconsent'}</label>
                <div class="col-lg-6">
                    <span class="switch prestashop-switch fixed-width-lg">
                        <input type="radio" name="SCM_COOKIE_GCM_COOKIELESS" id="gcm_cookieless_on"  value="1" {if $scm_config.GCM_COOKIELESS}checked{/if}>
                        <label for="gcm_cookieless_on">{l s='TAK' mod='scm_cookieconsent'}</label>
                        <input type="radio" name="SCM_COOKIE_GCM_COOKIELESS" id="gcm_cookieless_off" value="0" {if !$scm_config.GCM_COOKIELESS}checked{/if}>
                        <label for="gcm_cookieless_off">{l s='NIE' mod='scm_cookieconsent'}</label>
                        <a class="slide-button btn"></a>
                    </span>
                    <p class="help-block">{l s='Po wyborze odwiedzającego (także po odmowie) strona wysyła do Google anonimowe pomiary bez plików cookie. Przed wyborem nic nie jest wysyłane. Włącz tylko po konsultacji z prawnikiem: stosowanie art. 399 Prawa komunikacji elektronicznej do takich pomiarów nie jest rozstrzygnięte. Ochrona danych reklamowych (ads_data_redaction) nie jest wtedy stosowana.' mod='scm_cookieconsent'}</p>
                </div>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Mapowanie sygnałów Consent Mode v2' mod='scm_cookieconsent'}</legend>

            <p class="help-block" style="padding: 0 15px;">
                {l s='Każda kategoria w zakładce Kategorie cookies może być powiązana z jednym lub kilkoma sygnałami Consent Mode (oddzielonymi przecinkami w polu "Zdarzenie Consent Mode").' mod='scm_cookieconsent'}
            </p>

            <table class="table" style="margin: 0 15px; width: calc(100% - 30px);">
                <thead>
                    <tr>
                        <th>{l s='Sygnał Consent Mode v2' mod='scm_cookieconsent'}</th>
                        <th>{l s='Typowe użycie' mod='scm_cookieconsent'}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr><td><code class="scm-code-gtm">ad_storage</code></td><td>{l s='Cookies reklamowe (Google Ads, DoubleClick)' mod='scm_cookieconsent'}</td></tr>
                    <tr><td><code class="scm-code-gtm">ad_user_data</code></td><td>{l s='Wysyłka danych użytkownika do Google Ads (NOWE w v2)' mod='scm_cookieconsent'}</td></tr>
                    <tr><td><code class="scm-code-gtm">ad_personalization</code></td><td>{l s='Personalizacja reklam / remarketing (NOWE w v2)' mod='scm_cookieconsent'}</td></tr>
                    <tr><td><code class="scm-code-gtm">analytics_storage</code></td><td>{l s='Google Analytics 4, Universal Analytics' mod='scm_cookieconsent'}</td></tr>
                    <tr><td><code class="scm-code-gtm">functionality_storage</code></td><td>{l s='Cookies funkcjonalne (preferencje użytkownika)' mod='scm_cookieconsent'}</td></tr>
                    <tr><td><code class="scm-code-gtm">personalization_storage</code></td><td>{l s='Personalizacja treści' mod='scm_cookieconsent'}</td></tr>
                    <tr><td><code class="scm-code-gtm">security_storage</code></td><td>{l s='Cookies bezpieczeństwa (anty-fraud, reCAPTCHA)' mod='scm_cookieconsent'}</td></tr>
                </tbody>
            </table>
        </fieldset>

        <div class="panel-footer">
            <button type="submit" name="submitScmGcm" class="btn btn-primary pull-right">
                <i class="icon-save"></i> {l s='Zapisz Consent Mode v2' mod='scm_cookieconsent'}
            </button>
        </div>
    </form>

    {* GTM integration snippet *}
    <div class="panel">
        <div class="panel-heading"><i class="icon-code"></i> {l s='Jak podłączyć Google Tag Manager' mod='scm_cookieconsent'}</div>
        <div class="scm-rodo-card">
            <h4>{l s='Krok 1: Wpisz ID kontenera w zakładce Integracje' mod='scm_cookieconsent'}</h4>
            <p>{l s='Najprościej: podaj ID kontenera (GTM-XXXXXXX) w zakładce Integracje — moduł sam wstrzyknie snippet GTM bezpośrednio PO sygnale consent default. Jeżeli wdrażasz GTM ręcznie (inny moduł, szablon), jego kod musi ładować się PÓŹNIEJ niż bootstrap tego modułu.' mod='scm_cookieconsent'}</p>

            <h4 style="margin-top:14px;">{l s='Krok 2: W GTM ustaw default consent state' mod='scm_cookieconsent'}</h4>
            <p>{l s='NIE konfiguruj "Consent default" w GTM jeżeli używasz tego modułu — moduł już ustawia consent default w head. W GTM włącz tylko "Consent Overview" w ustawieniach kontenera, aby tagi respektowały sygnały consent.' mod='scm_cookieconsent'}</p>

            <h4 style="margin-top:14px;">{l s='Krok 3: Konfiguracja tagów w GTM' mod='scm_cookieconsent'}</h4>
            <p>{l s='Dla każdego tagu (GA4, Meta Pixel, Google Ads conversion) w sekcji "Advanced Settings → Consent Settings" wybierz "Require additional consent" i zaznacz odpowiednie sygnały (np. analytics_storage dla GA4, ad_storage + ad_user_data + ad_personalization dla Google Ads). Tag konwersji Google Ads ustaw na wyzwalacz zdarzenia niestandardowego purchase i mapuj zmienne warstwy danych ecommerce.value, ecommerce.currency, ecommerce.transaction_id. Alternatywnie włącz w zakładce Integracje opcję „Konwersje Google Ads bezpośrednio z modułu” i usuń tag konwersji z GTM.' mod='scm_cookieconsent'}</p>

            <h4 style="margin-top:14px;">{l s='Krok 4: Wyzwalacze zdarzeń GA4' mod='scm_cookieconsent'}</h4>
            <p>{l s='Moduł publikuje w dataLayer zdarzenia GA4: view_item_list, select_item, view_item, add_to_cart, remove_from_cart, view_cart, begin_checkout, add_shipping_info, add_payment_info, purchase, login, sign_up i search. Dla każdej nazwy utwórz wyzwalacz typu „Zdarzenie niestandardowe”. Tagi zdarzeń GA4 z opcją „Wysyłaj dane e-commerce → Warstwa danych” odczytają zdarzenia e-commerce bez dodatkowych zmiennych. Zdarzenia login, sign_up i search mają płaskie parametry (zmienne warstwy danych: method, search_term). Żadne zdarzenie nie zawiera danych osobowych klienta. Zdarzenia błędów i braku wyników: cart_error, voucher_rejected, form_error, shop_error, search_no_results, filter_no_results, view_out_of_stock. Zdarzenia zachowania: rage_click, dead_click, scroll_depth, form_abandon. Zdarzenia zaangażowania: generate_lead, contact_click, outbound_click, document_download, select_content, share, add_to_wishlist. Dla każdej z tych nazw utwórz wyzwalacz typu „Zdarzenie niestandardowe”. W tagu GA4 dla form_abandon ustaw pole transport_type na beacon, aby zdarzenie dotarło przy zamykaniu strony. Zdarzenie generate_lead oznacz w GA4 jako kluczowe zdarzenie (key event).' mod='scm_cookieconsent'}</p>

            <h4 style="margin-top:14px;">{l s='Krok 5: Microsoft Clarity (opcjonalnie)' mod='scm_cookieconsent'}</h4>
            <p>{l s='Clarity ładuje się dopiero po zgodzie na kategorię analityczną (analytics_storage), także gdy zgoda była udzielona wcześniej. Po wycofaniu zgody moduł zatrzymuje Clarity na stronie, nie uruchamia go ponownie bez cookies i usuwa cookies _clck oraz _clsk; kolejne strony nie ładują Clarity. Nie dodawaj Clarity w GTM — tag wstawiony przez GTM nie podlega zgodzie ustawionej w module.' mod='scm_cookieconsent'}</p>
        </div>
    </div>
    {/if}

    {* ========================================================== *}
    {*  TAB — CONVERSIONS (purchase order states)                    *}
    {* ========================================================== *}
    {if $scm_active_tab == 'conversions'}
    <form method="post" id="scm-conversions-form" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=conversions" class="scm-form panel">
        <div class="panel-heading"><i class="icon-shopping-cart"></i> {l s='Konwersje — statusy zamówień' mod='scm_cookieconsent'}</div>

        {if $scm_config.PURCHASE_BLOCKED_SAVED != '1'}
        <div class="alert alert-warning" id="scm-warning-states-unreviewed">
            <i class="icon-warning"></i>
            {l s='Sprawdź listę statusów — domyślnie zablokowane są statusy: błąd płatności, anulowane i zwrócone. Jeśli Tpay ma własny status błędu płatności, zaznacz go ręcznie. Lista nie była jeszcze zapisana.' mod='scm_cookieconsent'}
        </div>
        {/if}

        <div class="alert alert-info">
            <i class="icon-info-circle"></i>
            {l s='Zdarzenie zakupu (purchase) i konwersja Google Ads są wysyłane dla każdego zamówienia, chyba że jego bieżący status jest zaznaczony poniżej. NIE zaznaczaj statusów oczekiwania na płatność (Tpay, przelew bankowy, płatność przy odbiorze), ponieważ Tpay odsyła kupującego na stronę potwierdzenia, zanim potwierdzi płatność.' mod='scm_cookieconsent'}
        </div>

        <fieldset class="scm-fieldset">
            <legend>{l s='Podstawa wartości zamówienia' mod='scm_cookieconsent'}</legend>
            <div class="form-group">
                <label class="control-label" for="scm-value-basis">{l s='Wartość zakupu w GA4 i konwersjach Google Ads' mod='scm_cookieconsent'}</label>
                <select name="SCM_COOKIE_VALUE_BASIS" id="scm-value-basis" class="form-control">
                    <option value="net_products" {if $scm_config.VALUE_BASIS == 'net_products'}selected{/if}>{l s='Wartość netto produktów po rabatach, bez dostawy (net_products)' mod='scm_cookieconsent'}</option>
                    <option value="gross_total" {if $scm_config.VALUE_BASIS == 'gross_total'}selected{/if}>{l s='Kwota brutto zamówienia z dostawą (gross_total)' mod='scm_cookieconsent'}</option>
                </select>
                <p class="help-block" id="scm-value-basis-notice">{l s='Uwaga: zmiana podstawy zmienia każdą wartość raportowaną do Google Analytics i Google Ads (zakup, początek zamówienia, płatność zakończona). Po aktualizacji z wersji 2.3.0 ustawiona jest podstawa brutto, czyli ta sama wartość co dotychczas. Po przełączeniu na netto przelicz docelowy ROAS w Google Ads i oznacz datę zmiany.' mod='scm_cookieconsent'}</p>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Początek wysyłki zakupów' mod='scm_cookieconsent'}</legend>
            <div class="form-group">
                <label class="control-label" for="scm-emit-from">{l s='Zakupy od (czas sklepu, RRRR-MM-DD GG:MM:SS)' mod='scm_cookieconsent'}</label>
                <input type="text" name="SCM_COOKIE_EMIT_FROM" id="scm-emit-from" class="form-control" value="{$scm_config.EMIT_FROM|escape:'htmlall':'UTF-8'}" placeholder="2026-01-31 12:00:00">
                <p class="help-block">{l s='Zakupy są wysyłane tylko dla zamówień złożonych od tej chwili.' mod='scm_cookieconsent'}</p>
            </div>
        </fieldset>

        <fieldset class="scm-fieldset">
            <legend>{l s='Statusy blokujące zakup (zakup nie jest wysyłany)' mod='scm_cookieconsent'}</legend>
            {foreach from=$scm_order_states item=orderState}
            <div class="checkbox">
                <label for="scm-blocked-state-{$orderState.id_order_state|intval}">
                    <input type="checkbox" name="SCM_COOKIE_PURCHASE_BLOCKED_STATES[]" value="{$orderState.id_order_state|intval}" id="scm-blocked-state-{$orderState.id_order_state|intval}" {if in_array($orderState.id_order_state|intval, $scm_blocked_state_ids)}checked{/if}>
                    {$orderState.name|escape:'htmlall':'UTF-8'}
                </label>
            </div>
            {/foreach}
        </fieldset>

        <div class="panel-footer">
            <button type="submit" name="submitScmConversions" class="btn btn-primary pull-right">
                <i class="icon-save"></i> {l s='Zapisz ustawienia' mod='scm_cookieconsent'}
            </button>
        </div>
    </form>
    {/if}

    {* ========================================================== *}
    {*  TAB — CONSENT RECORDS (register, export, delete, retention)  *}
    {* ========================================================== *}
    {if $scm_active_tab == 'records'}
    <div id="scm-records-tab">

        <form method="post" id="scm-retention-form" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=records" class="scm-form panel">
            <div class="panel-heading"><i class="icon-time"></i> {l s='Okres przechowywania zgód' mod='scm_cookieconsent'}</div>
            <input type="hidden" name="scm_records_token" value="{$scm_records_token|escape:'html':'UTF-8'}">
            <div class="form-group">
                <label class="control-label" for="scm-consent-retention">{l s='Przechowuj zapisy zgód przez (miesiące, 13-72)' mod='scm_cookieconsent'}</label>
                <input type="number" min="13" max="72" step="1" name="SCM_COOKIE_CONSENT_RETENTION_MONTHS" id="scm-consent-retention" class="form-control" value="{$scm_config.CONSENT_RETENTION_MONTHS|escape:'html':'UTF-8'}">
                <p class="help-block">{l s='Starsze zapisy są usuwane automatycznie, najwyżej raz na godzinę.' mod='scm_cookieconsent'}</p>
            </div>
            <div class="panel-footer">
                <button type="submit" name="submitScmConsentRetention" class="btn btn-primary pull-right"><i class="icon-save"></i> {l s='Zapisz' mod='scm_cookieconsent'}</button>
            </div>
        </form>

        <form method="get" id="scm-records-lookup-form" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=records" class="scm-form panel">
            <div class="panel-heading"><i class="icon-search"></i> {l s='Wyszukaj zapisy po identyfikatorze zgody' mod='scm_cookieconsent'}</div>
            <input type="hidden" name="controller" value="AdminModules">
            <input type="hidden" name="configure" value="scm_cookieconsent">
            <input type="hidden" name="token" value="{$scm_records_token|escape:'html':'UTF-8'}">
            <input type="hidden" name="scm_tab" value="records">
            <input type="hidden" name="scm_records_token" value="{$scm_records_token|escape:'html':'UTF-8'}">
            <div class="form-group">
                <label class="control-label" for="scm-records-lookup-id">{l s='Identyfikator zgody' mod='scm_cookieconsent'}</label>
                <input type="text" name="scm_record_lookup" id="scm-records-lookup-id" class="form-control" maxlength="64" autocomplete="off" value="{if $scm_records.lookup}{$scm_records.lookup.consent_id|escape:'html':'UTF-8'}{/if}">
            </div>
            <div class="panel-footer">
                <button type="submit" id="scm-records-lookup-submit" class="btn btn-default pull-right"><i class="icon-search"></i> {l s='Szukaj' mod='scm_cookieconsent'}</button>
            </div>
        </form>

        {if $scm_records.lookup}
            {if $scm_records.lookup.rows}
            <table id="scm-records-result" class="table">
                <thead>
                    <tr>
                        <th>{l s='Czas' mod='scm_cookieconsent'}</th>
                        <th>{l s='Akcja' mod='scm_cookieconsent'}</th>
                        <th>{l s='Kategorie' mod='scm_cookieconsent'}</th>
                        <th>{l s='Wersja baneru' mod='scm_cookieconsent'}</th>
                    </tr>
                </thead>
                <tbody>
                    {foreach from=$scm_records.lookup.rows item=row}
                    <tr class="scm-record-row">
                        <td class="scm-record-time">{$row.time|escape:'html':'UTF-8'}</td>
                        <td class="scm-record-action">{$row.action|escape:'html':'UTF-8'}</td>
                        <td class="scm-record-categories">{$row.categories|escape:'html':'UTF-8'}</td>
                        <td class="scm-record-version"><a class="scm-banner-version-link" href="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=records&scm_banner_version={$row.version|escape:'url':'UTF-8'}&scm_records_token={$scm_records_token|escape:'url':'UTF-8'}">{$row.version|escape:'html':'UTF-8'}</a></td>
                    </tr>
                    {/foreach}
                </tbody>
            </table>
            {else}
            <p id="scm-records-empty">{l s='Brak zapisów dla tego identyfikatora.' mod='scm_cookieconsent'}</p>
            {/if}
        {/if}

        {if $scm_records.banner}
        <section id="scm-banner-texts" class="panel">
            <div class="panel-heading">{l s='Teksty baneru, wersja' mod='scm_cookieconsent'} {$scm_records.banner.version|escape:'html':'UTF-8'}</div>
            {foreach from=$scm_records.banner.languages item=bannerLanguage}
            <h4>{$bannerLanguage.language|escape:'html':'UTF-8'} <small>{$bannerLanguage.first_seen_at|escape:'html':'UTF-8'}</small></h4>
            <dl>
                {foreach from=$bannerLanguage.texts item=bannerText}
                <dt>{$bannerText.key|escape:'html':'UTF-8'}</dt>
                <dd>{$bannerText.value|escape:'html':'UTF-8'}</dd>
                {/foreach}
            </dl>
            <ul>
                {foreach from=$bannerLanguage.categories item=bannerCategory}
                <li><strong>{$bannerCategory.name|escape:'html':'UTF-8'}</strong>: {$bannerCategory.description|escape:'html':'UTF-8'}</li>
                {/foreach}
            </ul>
            {foreachelse}
            <p>{l s='Nie znaleziono tej wersji baneru.' mod='scm_cookieconsent'}</p>
            {/foreach}
        </section>
        {/if}

        <form method="post" id="scm-records-export-form" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=records" class="scm-form panel">
            <div class="panel-heading"><i class="icon-download"></i> {l s='Eksport CSV' mod='scm_cookieconsent'}</div>
            <input type="hidden" name="controller" value="AdminModules">
            <input type="hidden" name="configure" value="scm_cookieconsent">
            <input type="hidden" name="token" value="{$scm_records_token|escape:'html':'UTF-8'}">
            <input type="hidden" name="scm_tab" value="records">
            <input type="hidden" name="scm_records_export" value="1">
            <input type="hidden" name="scm_records_token" value="{$scm_records_token|escape:'html':'UTF-8'}">
            <div class="form-group">
                <label class="control-label" for="scm-export-from">{l s='Od' mod='scm_cookieconsent'}</label>
                <input type="date" name="scm_export_from" id="scm-export-from" class="form-control">
            </div>
            <div class="form-group">
                <label class="control-label" for="scm-export-to">{l s='Do' mod='scm_cookieconsent'}</label>
                <input type="date" name="scm_export_to" id="scm-export-to" class="form-control">
            </div>
            <p class="help-block">{l s='Najwyżej 366 dni.' mod='scm_cookieconsent'}</p>
            <div class="panel-footer">
                <button type="submit" id="scm-records-export-submit" class="btn btn-default pull-right"><i class="icon-download"></i> {l s='Pobierz CSV' mod='scm_cookieconsent'}</button>
            </div>
        </form>

        <form method="post" id="scm-records-counts-form" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=records" class="scm-form panel">
            <div class="panel-heading"><i class="icon-bar-chart"></i> {l s='Wybory zgody: strona docelowa i późniejsza' mod='scm_cookieconsent'}</div>
            <input type="hidden" name="scm_records_token" value="{$scm_records_token|escape:'html':'UTF-8'}">
            <div class="form-group">
                <label class="control-label" for="scm-counts-from">{l s='Od' mod='scm_cookieconsent'}</label>
                <input type="date" name="scm_counts_from" id="scm-counts-from" class="form-control" value="{$scm_records.counts.from|escape:'html':'UTF-8'}">
            </div>
            <div class="form-group">
                <label class="control-label" for="scm-counts-to">{l s='Do' mod='scm_cookieconsent'}</label>
                <input type="date" name="scm_counts_to" id="scm-counts-to" class="form-control" value="{$scm_records.counts.to|escape:'html':'UTF-8'}">
            </div>
            <p class="help-block">{l s='Najwyżej 366 dni. Tabela pokazuje tylko liczby, bez pojedynczych zapisów.' mod='scm_cookieconsent'}</p>
            <div class="panel-footer">
                <button type="submit" name="submitScmConsentCounts" id="scm-records-counts-submit" class="btn btn-default pull-right"><i class="icon-bar-chart"></i> {l s='Pokaż liczby' mod='scm_cookieconsent'}</button>
            </div>
        </form>

        {if $scm_records.counts.rows}
        <table id="scm-records-counts" class="table">
            <thead>
                <tr>
                    <th>{l s='Akcja' mod='scm_cookieconsent'}</th>
                    <th>{l s='Strona docelowa' mod='scm_cookieconsent'}</th>
                    <th>{l s='Późniejsza strona' mod='scm_cookieconsent'}</th>
                    <th>{l s='Nieznana' mod='scm_cookieconsent'}</th>
                </tr>
            </thead>
            <tbody>
                {foreach from=$scm_records.counts.rows item=countRow}
                <tr class="scm-count-row" data-action="{$countRow.action|escape:'html':'UTF-8'}">
                    <td>{$countRow.label|escape:'html':'UTF-8'}</td>
                    <td class="scm-count-landing">{$countRow.landing|intval}</td>
                    <td class="scm-count-later">{$countRow.later|intval}</td>
                    <td class="scm-count-unknown">{$countRow.unknown|intval}</td>
                </tr>
                {/foreach}
            </tbody>
        </table>
        <p class="help-block scm-records-counts-note">{l s='Liczby są orientacyjne: zapisy pochodzą z przeglądarki odwiedzającego, więc można je podrobić. Odwiedzający, który zostanie zapytany ponownie, jest liczony ponownie, a pusty adres odsyłający jest liczony jako strona docelowa.' mod='scm_cookieconsent'}</p>
        {/if}

        <form method="post" id="scm-records-delete-form" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=records" class="scm-form panel" onsubmit="return confirm('{l s='Usunąć wszystkie zapisy tego identyfikatora zgody? Tej operacji nie można cofnąć.' mod='scm_cookieconsent' js=1}');">
            <div class="panel-heading"><i class="icon-trash"></i> {l s='Usuń zapisy na żądanie' mod='scm_cookieconsent'}</div>
            <input type="hidden" name="scm_records_token" value="{$scm_records_token|escape:'html':'UTF-8'}">
            <div class="form-group">
                <label class="control-label" for="scm-records-delete-id">{l s='Identyfikator zgody' mod='scm_cookieconsent'}</label>
                <input type="text" name="scm_record_delete_id" id="scm-records-delete-id" class="form-control" maxlength="64" autocomplete="off">
            </div>
            <div class="panel-footer">
                <button type="submit" name="submitScmDeleteConsentRecords" id="scm-records-delete-submit" class="btn btn-danger pull-right"><i class="icon-trash"></i> {l s='Usuń' mod='scm_cookieconsent'}</button>
            </div>
        </form>
    </div>
    {/if}

    {* ========================================================== *}
    {*  TAB — APPEARANCE                                            *}
    {* ========================================================== *}
    {if $scm_active_tab == 'appearance'}
    <form method="post" action="{$scm_form_action|escape:'html':'UTF-8'}&scm_tab=appearance" class="scm-form panel">
        <div class="panel-heading"><i class="icon-paint-brush"></i> {l s='Kolory marki' mod='scm_cookieconsent'}</div>

        <div class="form-group">
            <label class="control-label col-lg-3">{l s='Kolor główny' mod='scm_cookieconsent'}</label>
            <div class="col-lg-6">
                <div class="scm-color-input">
                    <input type="color" name="SCM_COOKIE_COLOR_PRIMARY" value="{$scm_config.COLOR_PRIMARY|escape:'html':'UTF-8'}" class="scm-color-picker">
                    <input type="text" value="{$scm_config.COLOR_PRIMARY|escape:'html':'UTF-8'}" class="form-control scm-color-hex" readonly>
                </div>
                <p class="help-block">{l s='Kolor przycisku "Akceptuj wszystkie", obramowania i akcentów.' mod='scm_cookieconsent'}</p>
            </div>
        </div>

        <div class="form-group">
            <label class="control-label col-lg-3">{l s='Kolor akcentu' mod='scm_cookieconsent'}</label>
            <div class="col-lg-6">
                <div class="scm-color-input">
                    <input type="color" name="SCM_COOKIE_COLOR_ACCENT" value="{$scm_config.COLOR_ACCENT|escape:'html':'UTF-8'}" class="scm-color-picker">
                    <input type="text" value="{$scm_config.COLOR_ACCENT|escape:'html':'UTF-8'}" class="form-control scm-color-hex" readonly>
                </div>
                <p class="help-block">{l s='Kolor etykiety "Zawsze aktywne" oraz włączonego przełącznika kategorii wymaganej.' mod='scm_cookieconsent'}</p>
            </div>
        </div>

        <div class="scm-preview-wrapper">
            <h4>{l s='Podgląd kolorów' mod='scm_cookieconsent'}</h4>
            <div class="scm-preview-row">
                <button type="button" class="scm-preview-btn" style="background:{$scm_config.COLOR_PRIMARY};border-color:{$scm_config.COLOR_PRIMARY};">{l s='Akceptuj wszystkie' mod='scm_cookieconsent'}</button>
                <span class="scm-preview-toggle" style="background:{$scm_config.COLOR_PRIMARY};"><span class="scm-preview-knob"></span></span>
                <span class="scm-preview-label" style="color:{$scm_config.COLOR_ACCENT};">{l s='Zawsze aktywne' mod='scm_cookieconsent'}</span>
            </div>
        </div>

        <div class="panel-footer">
            <button type="submit" name="submitScmAppearance" class="btn btn-primary pull-right">
                <i class="icon-save"></i> {l s='Zapisz kolory' mod='scm_cookieconsent'}
            </button>
        </div>
    </form>

    <script>
    document.querySelectorAll('.scm-color-picker').forEach(function (picker) {
        picker.addEventListener('input', function () {
            picker.parentNode.querySelector('.scm-color-hex').value = picker.value;
        });
    });
    </script>
    {/if}

    {* ========================================================== *}
    {*  TAB 5 — RODO HELP                                           *}
    {* ========================================================== *}
    {if $scm_active_tab == 'rodo'}
    <div class="panel scm-rodo-help">
        <div class="panel-heading"><i class="icon-balance-scale"></i> {l s='Zgodność z RODO — wskazówki' mod='scm_cookieconsent'}</div>

        <div class="scm-rodo-card">
            <h4><i class="icon-check-circle text-success"></i> {l s='Co zapewnia ten moduł' mod='scm_cookieconsent'}</h4>
            <ul>
                <li>{l s='Świadoma, jednoznaczna i dobrowolna zgoda (art. 4 pkt 11 RODO) — żaden opcjonalny przełącznik nie jest zaznaczony domyślnie.' mod='scm_cookieconsent'}</li>
                <li>{l s='Wycofanie zgody równie łatwe jak jej udzielenie (art. 7 ust. 3 RODO) — widżet ponownego otwarcia banera.' mod='scm_cookieconsent'}</li>
                <li>{l s='Przycisk "Odrzuć opcjonalne" widoczny na pierwszej warstwie banera — wytyczne EROD 5/2020 i UODO.' mod='scm_cookieconsent'}</li>
                <li>{l s='Aktywne usuwanie cookies po odrzuceniu zgody.' mod='scm_cookieconsent'}</li>
                <li>{l s='Granularny wybór per kategoria (a nie "wszystko albo nic").' mod='scm_cookieconsent'}</li>
                <li>{l s='Czas przechowywania zgody konfigurowalny (zalecany: maks. 12 miesięcy).' mod='scm_cookieconsent'}</li>
                <li>{l s='Pełna integracja z Google Consent Mode v2 — wszystkie 7 sygnałów emitowane w <head> przed GTM, wraz z parametrami url_passthrough, ads_data_redaction i wait_for_update.' mod='scm_cookieconsent'}</li>
                <li>{l s='Meta Pixel ładowany WYŁĄCZNIE po zgodzie na kategorię marketingową — żadne żądanie do serwerów Meta nie jest wysyłane przed zgodą (zakładka Integracje).' mod='scm_cookieconsent'}</li>
            </ul>
        </div>

        <div class="scm-rodo-card">
            <h4><i class="icon-warning text-warning"></i> {l s='O czym musisz zadbać sam' mod='scm_cookieconsent'}</h4>
            <ul>
                <li>{l s='Uzupełnij dane administratora danych w zakładce Ustawienia.' mod='scm_cookieconsent'}</li>
                <li>{l s='Opublikuj politykę prywatności i podlinkuj ją w polu URL polityki prywatności.' mod='scm_cookieconsent'}</li>
                <li>{l s='Skonfiguruj identyfikatory GTM / GA4 / Google Ads / Meta Pixel w zakładce Integracje — moduł sam załaduje tagi we właściwej kolejności. Jeżeli wolisz wdrożyć tagi ręcznie, muszą ładować się PO skrypcie tego modułu.' mod='scm_cookieconsent'}</li>
                <li>{l s='Skonfiguruj rejestr zgód (np. log po stronie serwera) jeżeli wymaga tego ocena ryzyka.' mod='scm_cookieconsent'}</li>
                <li>{l s='Sprawdź wszystkie kategorie i wzorce nazw cookies pod kątem rzeczywistych skryptów na stronie.' mod='scm_cookieconsent'}</li>
            </ul>
        </div>

        <div class="scm-rodo-card">
            <h4><i class="icon-book"></i> {l s='Kluczowe podstawy prawne' mod='scm_cookieconsent'}</h4>
            <table class="table">
                <tr><td><strong>{l s='Zgoda na cookies' mod='scm_cookieconsent'}</strong></td><td>{l s='art. 6 ust. 1 lit. a RODO + art. 173 Prawa telekomunikacyjnego' mod='scm_cookieconsent'}</td></tr>
                <tr><td><strong>{l s='Obowiązek informacyjny' mod='scm_cookieconsent'}</strong></td><td>{l s='art. 13 RODO' mod='scm_cookieconsent'}</td></tr>
                <tr><td><strong>{l s='Prawo dostępu' mod='scm_cookieconsent'}</strong></td><td>{l s='art. 15 RODO' mod='scm_cookieconsent'}</td></tr>
                <tr><td><strong>{l s='Prawo do bycia zapomnianym' mod='scm_cookieconsent'}</strong></td><td>{l s='art. 17 RODO' mod='scm_cookieconsent'}</td></tr>
                <tr><td><strong>{l s='Prawo do sprzeciwu' mod='scm_cookieconsent'}</strong></td><td>{l s='art. 21 RODO' mod='scm_cookieconsent'}</td></tr>
                <tr><td><strong>{l s='Prawo wycofania zgody' mod='scm_cookieconsent'}</strong></td><td>{l s='art. 7 ust. 3 RODO' mod='scm_cookieconsent'}</td></tr>
                <tr><td><strong>{l s='Prawo skargi do UODO' mod='scm_cookieconsent'}</strong></td><td>{l s='art. 77 RODO' mod='scm_cookieconsent'}</td></tr>
            </table>
        </div>

        <div class="scm-rodo-card">
            <h4><i class="icon-external-link"></i> {l s='Przydatne źródła' mod='scm_cookieconsent'}</h4>
            <ul>
                <li><a href="https://uodo.gov.pl/" target="_blank" rel="noopener">Urząd Ochrony Danych Osobowych (UODO)</a></li>
                <li><a href="https://eur-lex.europa.eu/legal-content/PL/TXT/?uri=CELEX%3A02016R0679-20160504" target="_blank" rel="noopener">{l s='Tekst RODO (EUR-Lex)' mod='scm_cookieconsent'}</a></li>
                <li><a href="https://edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-052020-consent-under-regulation-2016679_pl" target="_blank" rel="noopener">{l s='Wytyczne EROD 5/2020 dot. zgody' mod='scm_cookieconsent'}</a></li>
                <li><a href="https://developers.google.com/tag-platform/security/concepts/consent-mode" target="_blank" rel="noopener">Google Consent Mode v2</a></li>
            </ul>
        </div>

        <div class="alert alert-warning">
            <strong><i class="icon-warning"></i> {l s='Wyłączenie odpowiedzialności:' mod='scm_cookieconsent'}</strong>
            {l s='Ten moduł jest narzędziem technicznym wspierającym zgodność z RODO, lecz nie zastępuje porady prawnej. Skonsultuj swoją politykę prywatności i rejestr czynności przetwarzania z prawnikiem lub IODO.' mod='scm_cookieconsent'}
        </div>
    </div>
    {/if}

    </div>{* /.scm-tab-content *}

</div>{* /.scm-admin-wrapper *}
