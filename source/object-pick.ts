import type {
	EmptyObject,
	ExcludeRestElement,
	IsAny,
	IsUnion,
	OmitIndexSignature,
} from 'type-fest';
import type {KeysOfMembers} from './internal-types.js';

// The keys in the list that each name one property. A union key names only one of its members at runtime, and which one is not known. The same goes for an `any` key.
type SingleKeys<Keys extends readonly unknown[]> = {
	[Index in keyof Keys]: true extends IsAny<Keys[Index]> | IsUnion<Keys[Index]> ? never : Keys[Index];
}[number];

// Both directions are needed. A literal key matches an index signature, and a widened key, such as `string`, matches every declared key it covers. An `any` key can be every key.
type MatchedKeys<ObjectType, Key> = IsAny<Key> extends true
	? keyof ObjectType
	: Extract<Key, keyof ObjectType> | Extract<keyof ObjectType, Key>;

// The keys that give an index signature instead of a property. `HasWidenedKey` is not used here, since it also matches a numeric enum member, which gives a property. Use `never` so inherited members of `Object.prototype` cannot satisfy the record.
type IndexSignatureKeys<Key extends PropertyKey> = Key extends unknown
	? {} extends Record<Key, never> ? Key : never
	: never;

// A property is as present as it is in the source when its key is certainly in the list and the source declares it. A rest element can be empty, so its keys are not certain. An index signature does not prove that the key exists.
type PresentKeys<ObjectType, Keys extends readonly PropertyKey[]> = Extract<SingleKeys<ExcludeRestElement<Keys>>, keyof OmitIndexSignature<ObjectType>>;

// A widened key gives an index signature, which must not be optional, since that would add `undefined` to its values. Pick it separately so `string` cannot absorb a known key such as `'id'`.
type RemainingProperties<ObjectType, Keys extends keyof ObjectType> = Pick<ObjectType, IndexSignatureKeys<Keys>> & {
	// A partial record can hold an explicit `undefined`. TypeScript treats that value as a missing property in an optional mapped type, so add it back for index signatures.
	[Key in Exclude<Keys, IndexSignatureKeys<Keys>>]?: Key extends keyof OmitIndexSignature<ObjectType> ? ObjectType[Key] : ObjectType[Key] | Extract<undefined, ObjectType[Key]>;
};

// `Writable` is not used here, since its branches for arrays, maps, and sets leave the result unreadable for a generic source. The `& {}` makes editors show the properties instead of the name of this type.
type Mutable<ObjectType> = {-readonly [Key in keyof ObjectType]: ObjectType[Key]} & {};

// Distributes over the object and over the list, so each combination keeps its own shape, and a discriminated union stays one.
// A result without properties is `EmptyObject`, since `{}` accepts any value. Do not wrap that check in a tuple. TypeScript would then include `EmptyObject` in the constraint for a generic source, which hides every picked property.
type ObjectPick<ObjectType, Keys extends readonly PropertyKey[]> = ObjectType extends unknown
	? Keys extends unknown
		? MatchedKeys<ObjectType, Keys[number]> extends never
			? EmptyObject
			: Mutable<
				& Pick<ObjectType, PresentKeys<ObjectType, Keys>>
				& RemainingProperties<ObjectType, Exclude<MatchedKeys<ObjectType, Keys[number]>, PresentKeys<ObjectType, Keys>>>
			>
		: never
	: never;

/**
Create a new object with only the given keys of an object, with strong typing.

A property is required in the result only when it is certain to be there. It is optional when the source declares it as optional, when the key comes from an index signature, or when the key may not be in the list, such as with a dynamic list or a key that is a union.

The result is a new plain object, so its properties are not `readonly`. The copy is shallow, and a getter becomes a plain value.

@example
```
import {objectPick} from 'ts-extras';

const user = {id: 1, name: 'Alice', email: 'alice@example.com'};

const picked = objectPick(user, ['id', 'name']);
//=> {id: 1, name: 'Alice'}
//   ^? {id: number; name: string}

const keys: Array<'id' | 'name'> = ['id'];

const dynamic = objectPick(user, keys);
//=> {id: 1}
//   ^? {id?: number; name?: string}
```

@note Inherited properties are also picked, such as a method or getter of a class, since the type declares them. The exception is a name that `Object.prototype` has, such as `toString` and `constructor`, which is only picked when it is an own property. Otherwise, a dynamic key could pick a built-in method from a record. The result still inherits from `Object.prototype`, so use `Object.hasOwn(result, key)` before reading a possibly absent property with one of these names. As a limitation, an overridden built-in method, such as `toString()` on a class or an array, is in the result type, but not in the result.

@note Inside a generic function, the properties of the result cannot be read when the type of a key is a type parameter, since TypeScript does not resolve the result type there. The caller of that function gets the exact type when the return type is inferred.

@category General
*/
// `KeysOfMembers` stays deferred for a generic source, so `keyof ObjectType` is also accepted, which TypeScript can resolve through the constraint.
export function objectPick<ObjectType extends object, const Keys extends ReadonlyArray<keyof ObjectType | KeysOfMembers<ObjectType>>>(object: ObjectType, keys: Keys): ObjectPick<ObjectType, Keys> {
	const presentKeys = keys.filter(key => key in Object.prototype ? Object.hasOwn(object, key) : key in object); // eslint-disable-line unicorn/no-computed-property-existence-check -- Inherited properties are included on purpose.

	// `Object.fromEntries()` defines each property instead of assigning it, so an own `__proto__` is copied as a normal property.
	return Object.fromEntries(presentKeys.map(key => [key, object[key]])) as ObjectPick<ObjectType, Keys>;
}
