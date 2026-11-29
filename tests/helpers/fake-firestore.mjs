// Minimal in-memory stand-in for the Firestore compat client surface used by
// sms/sms-store.mjs:
//   db.collection(name).doc(id?).get() / .set(data)
//   db.collection(name).where(field, '==', value).get()
// DocumentSnapshot -> { id, exists, data() }
// QuerySnapshot    -> { docs: [{ id, exists, data() }], size, empty }
// Data is cloned in and out so tests never share references with the store.

function clone(value) {
  return value === undefined ? undefined : structuredClone(value);
}

function matches(data, { field, op, value }) {
  if (op !== '==') throw new Error(`fake-firestore: unsupported where op ${op}`);
  return data?.[field] === value;
}

export function createFakeFirestore(seed = {}) {
  const store = new Map();
  let seq = 0;

  for (const [name, docs] of Object.entries(seed)) {
    const bucket = new Map();
    for (const [id, data] of Object.entries(docs)) bucket.set(id, clone(data));
    store.set(name, bucket);
  }

  function bucket(name) {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name);
  }

  function makeDocRef(name, id) {
    const docId = id ?? `auto-${++seq}`;
    return {
      id: docId,
      async get() {
        const data = bucket(name).get(docId);
        return {
          id: docId,
          exists: data !== undefined,
          data: () => clone(data),
        };
      },
      async set(data) {
        bucket(name).set(docId, clone(data));
      },
    };
  }

  function makeQuery(name, filters) {
    return {
      where(field, op, value) {
        return makeQuery(name, [...filters, { field, op, value }]);
      },
      async get() {
        const docs = [...bucket(name).entries()]
          .filter(([, data]) => filters.every((filter) => matches(data, filter)))
          .map(([id, data]) => ({ id, exists: true, data: () => clone(data) }));
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    };
  }

  return {
    collection(name) {
      const query = makeQuery(name, []);
      return {
        doc: (id) => makeDocRef(name, id),
        where: query.where,
        get: query.get,
      };
    },
    // Test-only inspection helpers.
    all(name) {
      return [...bucket(name).entries()].map(([id, data]) => ({ id, ...clone(data) }));
    },
    get(name, id) {
      return clone(bucket(name).get(id));
    },
    put(name, id, data) {
      bucket(name).set(id, clone(data));
    },
  };
}
