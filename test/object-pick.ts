import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expectTypeOf} from 'expect-type';
import type {EmptyObject} from 'type-fest';
import {objectKeys, objectPick} from '../source/index.js';

type User = {
	readonly id: number;
	name?: string;
	email: string | undefined;
};

const user: User = {id: 1, name: 'Alice', email: 'alice@example.com'};

test('objectPick()', () => {
	const source = {id: 1, name: 'Alice', email: 'alice@example.com'};
	const result = objectPick(source, ['id', 'name']);

	expectTypeOf(result).toEqualTypeOf<{id: number; name: string}>();
	assert.deepEqual(result, {id: 1, name: 'Alice'});
	assert.deepEqual(source, {id: 1, name: 'Alice', email: 'alice@example.com'});

	// @ts-expect-error - `nope` does not exist on the object
	assert.deepEqual(objectPick(source, ['id', 'nope']), {id: 1});

	// @ts-expect-error - `string` is wider than the keys of the object
	objectPick(source, ['id'] as string[]);

	// @ts-expect-error - the source must be an object
	assert.throws(() => objectPick(undefined, ['id']), TypeError);
});

test('objectPick() keeps the first position of a repeated key', () => {
	const keys = Object.freeze(['name', 'id', 'name'] as const);
	const result = objectPick(user, keys);

	expectTypeOf(result).toEqualTypeOf<{name?: string; id: number}>();
	assert.deepEqual(Object.keys(result), ['name', 'id']);
});

test('objectPick() keeps falsy values and the empty string key', () => {
	const result = objectPick({'': false, count: 0, label: ''}, ['', 'count', 'label']);
	expectTypeOf(result).toEqualTypeOf<{'': boolean; count: number; label: string}>();
	assert.deepEqual(result, {'': false, count: 0, label: ''});
});

test('objectPick() keeps optionality and removes `readonly`', () => {
	const result = objectPick(user, ['id', 'name', 'email']);
	expectTypeOf(result).toEqualTypeOf<{id: number; name?: string; email: string | undefined}>();

	result.id = 2;
	assert.equal(user.id, 1);

	// An absent property stays absent, and an explicit `undefined` is kept.
	const sparse: User = {id: 1, email: undefined};
	assert.deepEqual(objectPick(sparse, ['name', 'email']), {email: undefined});

	expectTypeOf(objectPick({a: 1} as const, ['a'])).toEqualTypeOf<{a: 1}>();
	expectTypeOf(objectPick({} as Readonly<Record<string, number>>, [] as string[])).toEqualTypeOf<Record<string, number>>();
});

test('objectPick() only removes `readonly` at the top level', () => {
	const source = Object.freeze({tags: Object.freeze(['one'])});
	const result = objectPick(source, ['tags']);

	expectTypeOf(result).toEqualTypeOf<{tags: readonly string[]}>();
	assert.equal(result.tags, source.tags);
	result.tags = ['two'];
	assert.deepEqual(source.tags, ['one']);
});

test('objectPick() distinguishes an absent option from an explicit override', () => {
	const options: {limit?: number; offset?: number | undefined} = {offset: undefined};
	const result = objectPick(options, ['limit', 'offset']);
	expectTypeOf(result).toEqualTypeOf<{limit?: number; offset?: number | undefined}>();

	const merged = {limit: 10, offset: 0, ...result};
	expectTypeOf(merged).toEqualTypeOf<{limit: number; offset: number | undefined}>();
	assert.deepEqual(merged, {limit: 10, offset: undefined});
});

test('objectPick() makes a key optional when it may not be in the list', () => {
	const source = {a: 1, b: 'b', c: true};

	// A dynamic list
	const dynamic = objectPick(source, ['a'] as Array<'a' | 'b'>);
	expectTypeOf(dynamic).toEqualTypeOf<{a?: number; b?: string}>();
	assert.deepEqual(dynamic, {a: 1});

	// A union key
	expectTypeOf(objectPick(source, ['a' as 'a' | 'b'])).toEqualTypeOf<{a?: number; b?: string}>();
	expectTypeOf(objectPick(source, ['a', 'a' as 'a' | 'b'])).toEqualTypeOf<{a: number; b?: string}>();
	expectTypeOf(objectPick(source, ['a'] as ['a' | 'b', ...Array<'a'>])).toEqualTypeOf<{a?: number; b?: string}>();

	// Rest elements, with fixed keys before, after, and on both sides
	expectTypeOf(objectPick(source, ['a'] as ['a', ...Array<'b'>])).toEqualTypeOf<{a: number; b?: string}>();
	expectTypeOf(objectPick(source, ['a'] as [...Array<'b'>, 'a'])).toEqualTypeOf<{a: number; b?: string}>();
	expectTypeOf(objectPick(source, ['a', 'c'] as ['a', ...Array<'b'>, 'c'])).toEqualTypeOf<{a: number; b?: string; c: boolean}>();

	// A union of lists
	expectTypeOf(objectPick(source, ['a'] as ['a'] | ['b', 'c'])).toEqualTypeOf<{a: number} | {b: string; c: boolean}>();
	expectTypeOf(objectPick(source, ['a'] as ['a'] | Array<'b'>)).toEqualTypeOf<{a: number} | {b?: string}>();
});

test('objectPick() accepts filtered objectKeys() and excludes the removed key', () => {
	const keys = objectKeys(user).filter(key => key !== 'email');
	const result = objectPick(user, keys);

	expectTypeOf(result).toEqualTypeOf<{id?: number; name?: string}>();
	assert.deepEqual(result, {id: 1, name: 'Alice'});
});

test('objectPick() with a readonly list', () => {
	const keys = ['id', 'name'] as const;
	const result = objectPick(user, keys);
	expectTypeOf(result).toEqualTypeOf<{id: number; name?: string}>();
	assert.deepEqual(result, {id: 1, name: 'Alice'});

	const dynamicKeys: ReadonlyArray<keyof User> = keys;
	expectTypeOf(objectPick(user, dynamicKeys)).toEqualTypeOf<{id?: number; name?: string; email?: string | undefined}>();
});

test('objectPick() with an untyped list or key', () => {
	const source = {a: 1, b: 'b'};

	const result = objectPick(source, ['a'] as any[]);
	expectTypeOf(result).toEqualTypeOf<{a?: number; b?: string}>();
	assert.deepEqual(result, {a: 1});

	expectTypeOf(objectPick(source, ['a'] as any)).toEqualTypeOf<{a?: number; b?: string}>();
	expectTypeOf(objectPick(source, ['a' as any])).toEqualTypeOf<{a?: number; b?: string}>();
	expectTypeOf(objectPick(source, ['a', 'b' as any])).toEqualTypeOf<{a: number; b?: string}>();
});

test('objectPick() with an empty list', () => {
	const result = objectPick({a: 1}, []);
	expectTypeOf(result).toEqualTypeOf<EmptyObject>();
	assert.deepEqual(result, {});
});

test('objectPick() with an index signature', () => {
	const record: Record<string, number> = {a: 1, b: 2};

	const literal = objectPick(record, ['a', 'nope']);
	expectTypeOf(literal).toEqualTypeOf<{a?: number; nope?: number}>();
	assert.deepEqual(literal, {a: 1});

	expectTypeOf(objectPick(record, ['a'] as string[])).toEqualTypeOf<Record<string, number>>();
	expectTypeOf(objectPick(record, ['a', 'b'] as ['a', string])).toEqualTypeOf<Record<string, number>>();
	expectTypeOf(objectPick(record, [] as Array<`on${string}`>)).toEqualTypeOf<Record<`on${string}`, number>>();
	expectTypeOf(objectPick(record, ['a'] as ['a', ...Array<`on${string}`>])).toEqualTypeOf<{a?: number; [key: `on${string}`]: number}>();

	// The value type must stay as it is. Only a union value shows an unwanted intersection of the required and the optional part.
	type Value = {a: 1} | {b: 2};
	expectTypeOf(objectPick({} as Record<string, Value>, [] as string[])).toEqualTypeOf<Record<string, Value>>();

	// @ts-expect-error - the record has only string keys
	objectPick(record, [1]);

	// A declared key is certain, although the object also has an index signature.
	const mixed: {a: 1; [key: string]: number} = {a: 1, b: 2};
	expectTypeOf(objectPick(mixed, ['a', 'b'])).toEqualTypeOf<{a: 1; b?: number}>();

	const keys: string[] = ['b'];
	const result = objectPick(mixed, ['a', ...keys]);
	expectTypeOf(result).toEqualTypeOf<{a: 1; [key: string]: number}>();
	assert.deepEqual(result, {a: 1, b: 2});
});

test('objectPick() keeps declared properties after a dynamic list of record keys', () => {
	const source: {readonly id: string; name?: string; [key: string]: unknown} = {id: 'abc', active: true};
	const keys: string[] = ['active'];
	const result = objectPick(source, [...keys, 'id', 'name']);

	expectTypeOf(result).toEqualTypeOf<{id: string; name?: string; [key: string]: unknown}>();
	assert.deepEqual(result, {active: true, id: 'abc'});
});

test('objectPick() restricts keys to the index signature pattern', () => {
	const source: {id: number; [key: `data-${string}`]: string} = {id: 1, 'data-name': 'Alice'};
	const result = objectPick(source, ['id', 'data-name', 'data-role']);

	expectTypeOf(result).toEqualTypeOf<{id: number; 'data-name'?: string; 'data-role'?: string}>();
	assert.deepEqual(result, {id: 1, 'data-name': 'Alice'});

	// @ts-expect-error - Only keys with the `data-` prefix are covered by the index signature.
	objectPick(source, ['name']);
});

test('objectPick() preserves explicit `undefined` in a partial record', () => {
	const overrides: Partial<Record<string, number>> = {limit: undefined};
	const result = objectPick(overrides, ['limit']);
	expectTypeOf(result).toEqualTypeOf<{limit?: number | undefined}>();

	const options = {limit: 10, ...result};
	expectTypeOf(options.limit).toEqualTypeOf<number | undefined>();
	assert.deepEqual(result, {limit: undefined});
	assert.equal(options.limit, undefined);
});

test('objectPick() with a union of objects', () => {
	type Shape = {kind: 'circle'; size: number; radius: 1} | {kind: 'label'; size: string; text: 'x'};
	const shape = {kind: 'circle', size: 1, radius: 1} as Shape;

	const result = objectPick(shape, ['kind', 'size']);
	expectTypeOf(result).toEqualTypeOf<{kind: 'circle'; size: number} | {kind: 'label'; size: string}>();
	assert.deepEqual(result, {kind: 'circle', size: 1});

	// A key that only some members have
	expectTypeOf(objectPick(shape, ['kind', 'radius'])).toEqualTypeOf<{kind: 'circle'; radius: 1} | {kind: 'label'}>();

	const absent = objectPick(shape, ['text']);
	expectTypeOf(absent).toEqualTypeOf<EmptyObject | {text: 'x'}>();
	assert.deepEqual(absent, {});

	// A widened key can still name a declared key of another member.
	expectTypeOf(objectPick({a: 1} as {a: 1} | Record<string, number>, ['a'] as string[])).toEqualTypeOf<{a?: 1} | Record<string, number>>();
});

test('objectPick() keeps the discriminant when the other keys are dynamic', () => {
	type Message = {kind: 'text'; content: string} | {kind: 'image'; content: Uint8Array};
	const messages: Message[] = [{kind: 'text', content: 'Hello'}, {kind: 'image', content: new Uint8Array([1, 2])}];
	const keys: Array<'content'> = ['content'];
	const results = messages.map(message => objectPick(message, ['kind', ...keys]));

	expectTypeOf(results).toEqualTypeOf<Array<{kind: 'text'; content?: string} | {kind: 'image'; content?: Uint8Array}>>();
	assert.notEqual(results[0], messages[0]);
	assert.deepEqual(results, messages);
});

test('objectPick() distributes over both the source and the key list', () => {
	type Response = {value: number; status: 'ok'} | {error: string; status: 'failed'};
	const select = (response: Response, keys: ['status'] | ['value', 'error']) => objectPick(response, keys);

	expectTypeOf(select).returns.toEqualTypeOf<{status: 'ok'} | {status: 'failed'} | {value: number} | {error: string}>();
	assert.deepEqual(select({status: 'failed', error: 'Offline'}, ['value', 'error']), {error: 'Offline'});
	assert.deepEqual(select({status: 'ok', value: 1}, ['status']), {status: 'ok'});
});

test('objectPick() returns a plain object for array indices and skips missing entries', () => {
	const source: Array<string | undefined> = ['one', undefined];
	const result = objectPick(source, [1, 2, 'length']);

	expectTypeOf(result).toEqualTypeOf<{1?: string | undefined; 2?: string | undefined; length: number}>();
	assert.deepEqual(result, {1: undefined, length: 2});
});

test('objectPick() preserves the exact types of readonly tuple slots', () => {
	const result = objectPick(['ready', 42] as const, ['1', 'length']);
	expectTypeOf(result).toEqualTypeOf<{'1': 42; length: 2}>();
	assert.deepEqual(result, {1: 42, length: 2});
});

test('objectPick() with number and symbol keys', () => {
	const symbol = Symbol('symbol');
	const source = {[symbol]: 'symbol', 1: 'one', other: true};

	const result = objectPick(source, [symbol, 1]);
	expectTypeOf(result).toEqualTypeOf<{[symbol]: string; 1: string}>();
	assert.deepEqual(result, {[symbol]: 'symbol', 1: 'one'});
});

test('objectPick() distinguishes symbols with the same description', () => {
	const first = Symbol('id');
	const second = Symbol('id');
	const source = {[first]: 1, [second]: 'two'};
	const keys: Array<typeof first | typeof second> = [second];
	const result = objectPick(source, keys);

	expectTypeOf(result).toEqualTypeOf<{[first]?: number; [second]?: string}>();
	assert.deepEqual(result, {[second]: 'two'});

	// @ts-expect-error - A new symbol with the same description is a different key.
	objectPick(source, [Symbol('id')]);
});

test('objectPick() keeps a required key alongside a numeric index signature', () => {
	const source: {count: number; [key: number]: string} = {count: 2, 1: 'one', 2: 'two'};
	const indices: number[] = [2, 3];
	const result = objectPick(source, ['count', ...indices]);

	expectTypeOf(result).toEqualTypeOf<{count: number; [key: number]: string}>();
	expectTypeOf(result[3]).toEqualTypeOf<string | undefined>();
	assert.deepEqual(result, {count: 2, 2: 'two'});
});

declare enum Status {Ok = 200, NotFound = 404}

test('objectPick() with numeric enum keys', () => {
	const source = {} as Record<Status, string>;

	// `declare enum` has no runtime form, so these are type-only. A numeric enum member names a property, although `number` is assignable to it.
	expectTypeOf(objectPick(source, [] as unknown as [Status.Ok])).toEqualTypeOf<{[Status.Ok]: string}>();
	expectTypeOf(objectPick(source, [] as Status[])).toEqualTypeOf<{[Status.Ok]?: string; [Status.NotFound]?: string}>();
	expectTypeOf(objectPick(source, [200 as Status])).toEqualTypeOf<{[Status.Ok]?: string; [Status.NotFound]?: string}>();
});

test('objectPick() with a generic source or key', () => {
	const pickId = <Type extends User>(value: Type): number => objectPick(value, ['id']).id;
	assert.equal(pickId(user), 1);

	const pickLength = <Type extends readonly string[]>(value: Type): number => objectPick(value, ['length']).length;
	assert.equal(pickLength(['a', 'b']), 2);

	const pickFromRecord = <Type extends Record<string, number>>(value: Type): number | undefined => objectPick(value, ['a']).a;
	assert.equal(pickFromRecord({a: 1}), 1);

	const pickKey = <Key extends keyof User>(key: Key) => objectPick(user, [key]);
	expectTypeOf(pickKey('id')).toEqualTypeOf<{id: number}>();
	expectTypeOf(pickKey('id' as 'id' | 'name')).toEqualTypeOf<{id?: number; name?: string}>();

	// Documented limitation: the result type is not resolved inside the function when a key is generic.
	// @ts-expect-error - `id` is always picked, but it is not readable here
	const pickIdAndKey = <Key extends keyof User>(key: Key): number => objectPick(user, ['id', key]).id;
	assert.equal(pickIdAndKey('name'), 1);
});

test('objectPick() preserves a literal key list through a generic wrapper', () => {
	const select = <Type extends object, const Keys extends ReadonlyArray<keyof Type>>(value: Type, keys: Keys) => objectPick(value, keys);
	const result = select(user, ['name', 'email']);
	expectTypeOf(result).toEqualTypeOf<{name?: string; email: string | undefined}>();
	assert.deepEqual(result, {name: 'Alice', email: 'alice@example.com'});
});

test('objectPick() with many keys', () => {
	type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
	type Repeat<Item, Result extends Item[] = []> = Result['length'] extends 300 ? Result : Repeat<Item, [...Result, Item]>;
	const source = {} as Record<`key${Digit}${Digit}`, number>;

	// The type must not hit the instantiation depth limit.
	expectTypeOf(objectPick(source, [] as unknown as [...Repeat<'key00'>, 'key99'])).toEqualTypeOf<{key00: number; key99: number}>();
});

test('objectPick() includes inherited properties', () => {
	class Base {
		get name() {
			return 'base';
		}

		method() {
			return 1;
		}
	}

	class Child extends Base {
		own = true;
	}

	const result = objectPick(new Child(), ['name', 'method', 'own']);
	expectTypeOf(result).toEqualTypeOf<{name: string; method: () => number; own: boolean}>();
	assert.deepEqual(Object.keys(result), ['name', 'method', 'own']);
	assert.equal(result.name, 'base');
	assert.equal(result.method(), 1);
	assert.equal(Object.getPrototypeOf(result), Object.prototype);
});

test('objectPick() copies non-enumerable properties, getter values, and references', () => {
	// `name` is inherited, and `message` is an own non-enumerable property.
	assert.deepEqual(objectPick(new TypeError('failed'), ['name', 'message']), {name: 'TypeError', message: 'failed'});

	let count = 0;
	const nested = {};
	const source = {
		get count() {
			count++;
			return count;
		},
		nested,
	};

	const result = objectPick(source, ['count', 'nested']);
	assert.equal(Object.getOwnPropertyDescriptor(result, 'count')?.value, 1);

	// The copy is shallow.
	assert.equal(result.nested, nested);
});

test('objectPick() only evaluates selected getters and propagates their errors', () => {
	const error = new Error('Unavailable');
	const source = {
		id: 1,
		get details(): string {
			throw error;
		},
	};

	assert.deepEqual(objectPick(source, ['id']), {id: 1});
	assert.throws(() => objectPick(source, ['details']), error);
});

test('objectPick() reads inherited getters on the source and creates writable data properties', () => {
	class Account {
		#balance = 100;

		get balance() {
			return this.#balance;
		}
	}

	const source = new Account();
	const result = objectPick(source, ['balance']);

	expectTypeOf(result).toEqualTypeOf<{balance: number}>();
	assert.deepEqual(Object.getOwnPropertyDescriptor(result, 'balance'), {
		value: 100,
		writable: true,
		enumerable: true,
		configurable: true,
	});
	result.balance = 0;
	assert.equal(source.balance, 100);
});

test('objectPick() handles a dictionary without a prototype that shadows built-in names', () => {
	const source = Object.create(null) as Record<string, number>;
	source['constructor'] = 1;
	source['hasOwnProperty'] = 2;
	const result = objectPick(source, ['constructor', 'hasOwnProperty', 'toString']);

	expectTypeOf(result).toEqualTypeOf<{constructor?: number; hasOwnProperty?: number; toString?: number}>();
	assert.deepEqual(result, {constructor: 1, hasOwnProperty: 2});
});

test('objectPick() ignores the names of `Object.prototype` unless they are own', () => {
	const record: Record<string, number> = {a: 1};
	const picked = objectPick(record, ['a', 'toString', 'constructor', '__proto__']);
	expectTypeOf(picked).toEqualTypeOf<{a?: number; toString?: number; constructor?: number; __proto__?: number}>();
	assert.deepEqual(Reflect.ownKeys(picked), ['a']);
	assert.equal(typeof picked.toString, 'function');

	assert.deepEqual(objectPick({toString: 1}, ['toString']), {toString: 1});

	// Documented limitation: the type has the overridden method, but the result does not.
	class Named {
		toString() {
			return 'named';
		}
	}

	const named = objectPick(new Named(), ['toString']);
	expectTypeOf(named).toEqualTypeOf<{toString: () => string}>();
	assert.equal(Object.hasOwn(named, 'toString'), false);
});

test('objectPick() copies an own `__proto__` without changing the prototype', () => {
	const source = JSON.parse('{"__proto__": {"polluted": true}}') as Record<string, unknown>;
	const result = objectPick(source, ['__proto__']);

	assert.deepEqual(Object.keys(result), ['__proto__']);
	assert.equal(Object.getPrototypeOf(result), Object.prototype);
	assert.deepEqual(Object.getOwnPropertyDescriptor(result, '__proto__')?.value, {polluted: true});
});
