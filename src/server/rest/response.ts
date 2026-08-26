import { NextResponse } from "next/server";

export interface RestApiResponse<T = any> {
  data?: T;
  error?: string;
  message?: string;
  statusCode: number;
  timestamp: string;
}

export class RestResponse {
  /**
   * 200 OK — Successful retrieval or computation
   */
  static success<T>(
    data: T,
    options?: {
      cacheControl?: string;
      headers?: Record<string, string>;
      status?: number;
    }
  ): NextResponse {
    const headers = new Headers(options?.headers || {});
    headers.set("Content-Type", "application/json");

    if (options?.cacheControl) {
      headers.set("Cache-Control", options.cacheControl);
    }

    return new NextResponse(JSON.stringify(data), {
      status: options?.status || 200,
      headers,
    });
  }

  /**
   * 201 Created — Resource successfully created
   */
  static created<T>(data: T, location?: string): NextResponse {
    const headers = new Headers({ "Content-Type": "application/json" });
    if (location) headers.set("Location", location);

    return new NextResponse(JSON.stringify(data), {
      status: 201,
      headers,
    });
  }

  /**
   * 204 No Content — Action succeeded with no body
   */
  static noContent(): NextResponse {
    return new NextResponse(null, { status: 204 });
  }

  /**
   * 400 Bad Request — Validation or payload format failure
   */
  static badRequest(message: string, details?: any): NextResponse {
    return NextResponse.json(
      {
        error: "Bad Request",
        message,
        details,
        statusCode: 400,
        timestamp: new Date().toISOString(),
      },
      { status: 400 }
    );
  }

  /**
   * 401 Unauthorized — Authentication required or access token expired
   */
  static unauthorized(message = "Authentication required. Please sign in with Spotify."): NextResponse {
    return NextResponse.json(
      {
        error: "Unauthorized",
        message,
        needsAuth: true,
        statusCode: 401,
        timestamp: new Date().toISOString(),
      },
      { status: 401 }
    );
  }

  /**
   * 404 Not Found — Resource does not exist
   */
  static notFound(message = "Requested resource not found"): NextResponse {
    return NextResponse.json(
      {
        error: "Not Found",
        message,
        statusCode: 404,
        timestamp: new Date().toISOString(),
      },
      { status: 404 }
    );
  }

  /**
   * 429 Too Many Requests — Rate limit exceeded
   */
  static rateLimited(retryAfterSeconds = 5): NextResponse {
    return NextResponse.json(
      {
        error: "Too Many Requests",
        message: `Rate limit exceeded. Retry after ${retryAfterSeconds} seconds.`,
        statusCode: 429,
        timestamp: new Date().toISOString(),
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSeconds),
        },
      }
    );
  }

  /**
   * 500 Internal Server Error
   */
  static serverError(error: any): NextResponse {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: errorMessage,
        statusCode: 500,
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
