/**
 * Sanitizes an identifier by removing all non-alphanumeric characters except underscores.
 */
export function sanitizeIdentifier(identifier: string): string {
  return identifier.replace(/[^a-zA-Z0-9_]/g, '');
}

/**
 * Processing when the table name is a keyword in SQLite.
 */
export function sanitizeKeyword(identifier: string): string {
  return '`' + sanitizeIdentifier(identifier) + '`';
}

/**
 * Handles GET requests to fetch records from any D1 table
 */
export async function handleRestGet(db: D1Database, url: URL, tableName: string, id?: string): Promise<Response> {
  const table = sanitizeKeyword(tableName);
  const searchParams = url.searchParams;

  try {
    let query = `SELECT * FROM ${table}`;
    const params: any[] = [];
    const conditions: string[] = [];

    // Handle ID filter
    if (id) {
      conditions.push('id = ?');
      params.push(id);
    }

    // Handle search parameters (basic column filtering)
    for (const [key, value] of searchParams.entries()) {
      if (['sort_by', 'order', 'limit', 'offset', 'userId', 'user_id'].includes(key)) continue;

      const sanitizedKey = sanitizeIdentifier(key);
      conditions.push(`${sanitizedKey} = ?`);
      params.push(value);
    }

    // Handle user_id / userId alias
    const userIdFilter = searchParams.get('userId') || searchParams.get('user_id');
    if (userIdFilter && tableName === 'plays') {
      conditions.push('user_id = ?');
      params.push(userIdFilter);
    }

    // Add WHERE clause if there are conditions
    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }

    // Handle sorting
    const sortBy = searchParams.get('sort_by');
    if (sortBy) {
      const order = searchParams.get('order')?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
      query += ` ORDER BY ${sanitizeIdentifier(sortBy)} ${order}`;
    }

    // Handle pagination
    const limit = searchParams.get('limit');
    if (limit) {
      query += ` LIMIT ?`;
      params.push(parseInt(limit, 10));

      const offset = searchParams.get('offset');
      if (offset) {
        query += ` OFFSET ?`;
        params.push(parseInt(offset, 10));
      }
    }

    const results = await db.prepare(query).bind(...params).all();
    return Response.json(results);
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

/**
 * Handles POST requests to create new records
 */
export async function handleRestPost(db: D1Database, tableName: string, data: any): Promise<Response> {
  const table = sanitizeKeyword(tableName);

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return Response.json({ error: 'Invalid data format' }, { status: 400 });
  }

  try {
    const columns = Object.keys(data).map(sanitizeIdentifier);
    const placeholders = columns.map(() => '?').join(', ');
    const query = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;
    const params = columns.map((col) => data[col]);

    const result = await db.prepare(query).bind(...params).run();
    return Response.json({ message: 'Resource created successfully', data, meta: result.meta }, { status: 201 });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

/**
 * Handles PUT/PATCH requests to update records
 */
export async function handleRestUpdate(db: D1Database, tableName: string, id: string, data: any): Promise<Response> {
  const table = sanitizeKeyword(tableName);

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return Response.json({ error: 'Invalid data format' }, { status: 400 });
  }

  try {
    const setColumns = Object.keys(data)
      .map(sanitizeIdentifier)
      .map((col) => `${col} = ?`)
      .join(', ');

    const query = `UPDATE ${table} SET ${setColumns} WHERE id = ?`;
    const params = [...Object.values(data), id];

    const result = await db.prepare(query).bind(...params).run();
    return Response.json({ message: 'Resource updated successfully', data, meta: result.meta });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

/**
 * Handles DELETE requests to remove records
 */
export async function handleRestDelete(db: D1Database, tableName: string, id: string): Promise<Response> {
  const table = sanitizeKeyword(tableName);

  try {
    const query = `DELETE FROM ${table} WHERE id = ?`;
    const result = await db.prepare(query).bind(id).run();
    return Response.json({ message: 'Resource deleted successfully', meta: result.meta });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
