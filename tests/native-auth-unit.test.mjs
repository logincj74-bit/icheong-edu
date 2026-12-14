import test from 'node:test';
import assert from 'node:assert/strict';
import {authReturn,nativeClientOptions,WEB_AUTH_RETURN} from '../native-auth-config.js';
test('native mail always uses exact existing allowed web URL',()=>{for(const href of ['capacitor://localhost/','https://localhost/','https://evil.invalid/#access_token=synthetic'])assert.equal(authReturn(true,href),WEB_AUTH_RETURN);assert.equal(authReturn(false,'https://logincj74-bit.github.io/icheong-edu/#my-page'),'https://logincj74-bit.github.io/icheong-edu/');});
test('native sessions are isolated and URL token detection is disabled; web defaults preserved',()=>{assert.deepEqual(nativeClientOptions(false),{});assert.equal(nativeClientOptions(true).auth.storageKey,'icheong-edu-native');assert.equal(nativeClientOptions(true).auth.detectSessionInUrl,false);assert.equal(nativeClientOptions(true).auth.persistSession,true);});
