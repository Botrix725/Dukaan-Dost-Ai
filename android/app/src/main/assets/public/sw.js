/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "3c7b3eed93e1cafb07791c95549d38cb"
  }, {
    "url": "pwa-512x512.png",
    "revision": "4ac848aeb4fff2be3c18c85fde368eb4"
  }, {
    "url": "pwa-192x192.png",
    "revision": "4618f7f3acca1abe860b4922690e1870"
  }, {
    "url": "index.html",
    "revision": "daa2531742fcb8563787345cf0193eb7"
  }, {
    "url": "icon.svg",
    "revision": "c8721468ed5cb6fe5ad824f05d075e9e"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "ca820aef6404e46983c2560b66e8c5f2"
  }, {
    "url": "assets/web-B4g41tml.js",
    "revision": null
  }, {
    "url": "assets/web-7SQ-Xf0B.js",
    "revision": null
  }, {
    "url": "assets/index-CNEnzGtg.js",
    "revision": null
  }, {
    "url": "assets/index-B9buykD0.css",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "ca820aef6404e46983c2560b66e8c5f2"
  }, {
    "url": "icon.svg",
    "revision": "c8721468ed5cb6fe5ad824f05d075e9e"
  }, {
    "url": "pwa-192x192.png",
    "revision": "4618f7f3acca1abe860b4922690e1870"
  }, {
    "url": "pwa-512x512.png",
    "revision": "4ac848aeb4fff2be3c18c85fde368eb4"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "3c7b3eed93e1cafb07791c95549d38cb"
  }, {
    "url": "manifest.webmanifest",
    "revision": "3d248b28d242c5bbcda729e9bc827fd9"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
