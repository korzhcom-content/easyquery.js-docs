---
title: The version check without a license key
slug: tutorials/version-check
sidebar:
  order: 100
---

Starting with version 7.5.1, when EasyQuery.JS finds no license key, it asks korzh.com whether the version you are using is the latest release. This happens at the moment the library opens its license key dialog. If a newer release exists, the dialog shows one extra line: "You are using EasyQuery.JS 7.4.2. The latest release is 7.5.0." The request runs alongside the dialog and never delays it. If the request fails or is blocked, the dialog looks exactly as before. An application with any license key, including an expired or invalid one, never makes this request.

## What is sent

The library sends one `POST` request to `https://account.korzh.com/api/license/version-check` with these fields:

| Field | Value |
|---|---|
| `version` | The EasyQuery.JS version, e.g. `7.5.1` |
| `ptag`, `apptype` | The kind of backend the library talks to, e.g. `EQN-ANC` and `asp-net-core-razor`. The server reports it, unless you set it yourself (see below) |
| `iid` | A random install id, generated once and kept in the browser's `localStorage` under `eq.iid` |
| `appName` | The name of your application, only if you set one (see below) |

No personal data is sent, and nothing from your data model, queries or results. If you then request a trial key in the same dialog, the install id is sent along with that request as well, so we can tell that the trial belongs to the application that just started.

## Describing your application

Starting with version 7.5.2, you can tell the library the type and the name of your application, and both are sent with the version check. Call `setAppInfo()` before `useEnterprise()`, because the check starts from `useEnterprise()`:

```js
const context = view.getContext();
context
    .setAppInfo({ type: 'asp-net-core-spa', name: 'Northwind Reports' })
    .useEndpoint('/api/easyquery')
    .useEnterprise(() => {
        view.init(viewOptions);
    });
```

The properties of the object you pass:

| Property | Value |
|---|---|
| `type` | Required. One of `asp-net-core-razor`, `asp-net-core-spa` (Angular, React or Vue on ASP.NET Core), `asp-net-4-mvc`, `asp-net-4-webforms`, `net-winforms`, `net-wpf`, `webapp-other` or `other` |
| `name` | Optional. The name of your application |
| `platform` | Optional. `EQN-ANC` for ASP.NET Core or `EQN-ASP` for ASP.NET 4. For the ASP.NET types you can leave it out, because it follows from `type` |

The type and platform you set here are used instead of the ones the server reports.

In version 7.5.1, use `setAppName('Northwind Reports')` instead. It sets only the name. It still works in newer versions, but it is deprecated, and so is `useBackend()`.

There is also an `appName` option for `init()`. It only takes effect when `init()` runs before `useEnterprise()`. In the usual setup shown above, `init()` runs inside the `useEnterprise()` callback, which is too late.

## Turning it off

To send nothing, call `disableVersionCheck()` before `useEnterprise()`:

```js
const context = view.getContext();
context
    .disableVersionCheck()
    .useEndpoint('/api/easyquery')
    .useEnterprise(() => {
        view.init(viewOptions);
    });
```

Or set a global flag anywhere before `useEnterprise()` is called, for example in a script that runs before the page's own code:

```js
window.EQ_NO_VERSION_CHECK = true;
```

Either way, the library makes no request and sends no install id with a trial key request. It also shows no version warning. There is a `noVersionCheck` option for `init()` too, with the same limit as `appName`: it only works when `init()` runs before `useEnterprise()`.
