// Generated from @leetkob/api OpenAPI spec. Do not edit by hand — run `npm run openapi:gen`.
export interface paths {
    "/v1/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Is the server up */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/version": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The commit the server was built from */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Log in with an email and a password */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        email: string;
                        password: string;
                    };
                };
            };
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            token?: string;
                            expiresAt?: string;
                            user?: {
                                id?: number;
                                email?: string;
                                /** @enum {string} */
                                role?: "admin" | "ta" | "student";
                            };
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The caller */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            email?: string;
                            /** @enum {string} */
                            role?: "admin" | "ta" | "student";
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Change your own password */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        currentPassword: string;
                        newPassword: string;
                    };
                };
            };
            responses: {
                /** @description No body */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Search the accounts, newest first (admin) */
        get: {
            parameters: {
                query?: {
                    /** @description A part of the email, in any case. */
                    q?: string;
                    role?: "admin" | "ta" | "student";
                    /** @description An integer from 1, in digits. Default 1. */
                    page?: string;
                    /** @description An integer from 1 to 100, in digits. Default 20. */
                    pageSize?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items?: {
                                id?: number;
                                email?: string;
                                /** @enum {string} */
                                role?: "admin" | "ta" | "student";
                                createdAt?: string;
                            }[];
                            page?: number;
                            pageSize?: number;
                            total?: number;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        /** Create an account (admin) */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** Format: email */
                        email: string;
                        password: string;
                        /** @enum {string} */
                        role: "admin" | "ta" | "student";
                    };
                };
            };
            responses: {
                /** @description Default Response */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            email?: string;
                            /** @enum {string} */
                            role?: "admin" | "ta" | "student";
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/users/{userId}/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Set the password of a TA or a student, confirmed with the admin's own (admin) */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    userId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        adminPassword: string;
                        newPassword: string;
                    };
                };
            };
            responses: {
                /** @description No body */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/classes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The caller's classes; every class for an admin */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items?: {
                                id?: number;
                                code?: string;
                                name?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        /** Create a class (admin) */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        code: string;
                        name: string;
                    };
                };
            };
            responses: {
                /** @description Default Response */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            code?: string;
                            name?: string;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/classes/{classId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Rename a class (admin) */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    classId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        name: string;
                    };
                };
            };
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            code?: string;
                            name?: string;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        trace?: never;
    };
    "/v1/classes/{classId}/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The TAs and students of a class (admin, TA) */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    classId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items?: {
                                id?: number;
                                email?: string;
                                /** @enum {string} */
                                role?: "admin" | "ta" | "student";
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        /** Add a TA (admin) or a student (TA of the class) */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    classId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        email: string;
                        /** @enum {string} */
                        role: "ta" | "student";
                    };
                };
            };
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            classId?: number;
                            user?: {
                                id?: number;
                                email?: string;
                                /** @enum {string} */
                                role?: "admin" | "ta" | "student";
                            };
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/classes/{classId}/members/{userId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove a TA from a class (admin) */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    classId: string;
                    userId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description No body */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/classes/{classId}/labs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List the labs of a class (TA, student) */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    classId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items?: {
                                id?: number;
                                title?: string;
                                deadline?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        /** Create a lab with its constraints and tests (TA) */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    classId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        title: string;
                        statement: string;
                        deadline: string;
                        /** @default 1000 */
                        timeLimitMs?: number;
                        /** @default 256 */
                        memoryLimitMb?: number;
                        constraints: {
                            code: string;
                            text: string;
                            deduction: number;
                        }[];
                        tests: {
                            input: string;
                            expectedOutput: string;
                        }[];
                    };
                };
            };
            responses: {
                /** @description Default Response */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            classId?: number;
                            title?: string;
                            statement?: string;
                            deadline?: string;
                            timeLimitMs?: number;
                            memoryLimitMb?: number;
                            constraints?: {
                                code?: string;
                                text?: string;
                                deduction?: number;
                            }[];
                            reviewNotice?: string;
                            publishedAt?: string | null;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/labs/{labId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** A lab, without its tests (TA, student) */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    labId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            classId?: number;
                            title?: string;
                            statement?: string;
                            deadline?: string;
                            timeLimitMs?: number;
                            memoryLimitMb?: number;
                            constraints?: {
                                code?: string;
                                text?: string;
                                deduction?: number;
                            }[];
                            reviewNotice?: string;
                            publishedAt?: string | null;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/labs/{labId}/submissions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Submit code for a lab (student) */
        post: {
            parameters: {
                query?: never;
                header?: {
                    /** @description Required. A new UUID per submission. */
                    "idempotency-key"?: string;
                };
                path: {
                    labId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @enum {string} */
                        language: "cpp";
                        code: string;
                    };
                };
            };
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/submissions/{submissionId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Status and test results (student) */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    submissionId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            labId?: number;
                            language?: string;
                            status?: string;
                            createdAt?: string;
                            tests?: {
                                position?: number;
                                status?: string;
                                timeMs?: number | null;
                                memoryKb?: number | null;
                            }[];
                            marks?: {
                                score?: number;
                                deductions?: {
                                    constraint?: {
                                        code?: string;
                                        text?: string;
                                        deduction?: number;
                                    };
                                    evidence?: {
                                        line?: number;
                                        text?: string;
                                    }[];
                                }[];
                                appealsUntil?: string;
                            } | null;
                            appeals?: {
                                id?: number;
                                submissionId?: number;
                                constraint?: {
                                    code?: string;
                                    text?: string;
                                    deduction?: number;
                                };
                                reason?: string;
                                /** @enum {string} */
                                status?: "pending" | "accepted" | "rejected";
                                createdAt?: string;
                                response?: string | null;
                                decidedAt?: string | null;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/labs/{labId}/review-queue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The verdicts a TA has to look at (TA) */
        get: {
            parameters: {
                query?: {
                    /** @description An integer from 1, in digits. Default 1. */
                    page?: string;
                    /** @description An integer from 1 to 100, in digits. Default 20. */
                    pageSize?: string;
                };
                header?: never;
                path: {
                    labId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            provisional?: boolean;
                            items?: {
                                submissionId?: number;
                                student?: {
                                    id?: number;
                                    email?: string;
                                };
                                submittedAt?: string;
                                constraint?: {
                                    code?: string;
                                    text?: string;
                                    deduction?: number;
                                };
                                verdict?: string;
                                evidence?: {
                                    line?: number;
                                    text?: string;
                                }[];
                                source?: string;
                                unsureReason?: string | null;
                                decision?: {
                                    verdict?: string;
                                    evidence?: {
                                        line?: number;
                                        text?: string;
                                    }[];
                                    by?: {
                                        id?: number;
                                        email?: string;
                                    };
                                    at?: string;
                                } | null;
                            }[];
                            page?: number;
                            pageSize?: number;
                            total?: number;
                            pending?: number;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/submissions/{submissionId}/review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Code and every verdict (TA) */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    submissionId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            submissionId?: number;
                            labId?: number;
                            student?: {
                                id?: number;
                                email?: string;
                            };
                            submittedAt?: string;
                            status?: string;
                            code?: string;
                            verdicts?: {
                                constraint?: {
                                    code?: string;
                                    text?: string;
                                    deduction?: number;
                                };
                                verdict?: string;
                                evidence?: {
                                    line?: number;
                                    text?: string;
                                }[];
                                source?: string;
                                unsureReason?: string | null;
                                decision?: {
                                    verdict?: string;
                                    evidence?: {
                                        line?: number;
                                        text?: string;
                                    }[];
                                    by?: {
                                        id?: number;
                                        email?: string;
                                    };
                                    at?: string;
                                } | null;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/submissions/{submissionId}/verdicts/{constraintCode}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Decide a verdict: pass, or violation with lines (TA) */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    submissionId: string;
                    constraintCode: string;
                };
                cookie?: never;
            };
            /** @description `verdict`: "pass" or "violation". `lines`: line numbers of the code; a violation needs at least one, a pass takes none. */
            requestBody: {
                content: {
                    "application/json": unknown;
                };
            };
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            constraint?: {
                                code?: string;
                                text?: string;
                                deduction?: number;
                            };
                            verdict?: string;
                            evidence?: {
                                line?: number;
                                text?: string;
                            }[];
                            source?: string;
                            unsureReason?: string | null;
                            decision?: {
                                verdict?: string;
                                evidence?: {
                                    line?: number;
                                    text?: string;
                                }[];
                                by?: {
                                    id?: number;
                                    email?: string;
                                };
                                at?: string;
                            } | null;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/labs/{labId}/publish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Publish the marks of a lab, once every queued verdict is decided (TA) */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    labId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            labId?: number;
                            publishedAt?: string;
                            publishedBy?: {
                                id?: number;
                                email?: string;
                            };
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/submissions/{submissionId}/appeals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Appeal a deduction, within 7 days of Publish (student) */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    submissionId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        constraintCode: string;
                        /** @description 10 to 2000 characters, not counting whitespace at both ends. */
                        reason: string;
                    };
                };
            };
            responses: {
                /** @description Default Response */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            submissionId?: number;
                            constraint?: {
                                code?: string;
                                text?: string;
                                deduction?: number;
                            };
                            reason?: string;
                            /** @enum {string} */
                            status?: "pending" | "accepted" | "rejected";
                            createdAt?: string;
                            response?: string | null;
                            decidedAt?: string | null;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/labs/{labId}/appeals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The appeals of a lab (TA) */
        get: {
            parameters: {
                query?: {
                    /** @description pending, accepted or rejected. All three when left out. */
                    status?: string;
                    /** @description An integer from 1 to 2147483647, in digits. Default 1. */
                    page?: string;
                    /** @description An integer from 1 to 100, in digits. Default 20. */
                    pageSize?: string;
                };
                header?: never;
                path: {
                    labId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items?: {
                                id?: number;
                                submissionId?: number;
                                constraint?: {
                                    code?: string;
                                    text?: string;
                                    deduction?: number;
                                };
                                reason?: string;
                                /** @enum {string} */
                                status?: "pending" | "accepted" | "rejected";
                                createdAt?: string;
                                response?: string | null;
                                decidedAt?: string | null;
                                student?: {
                                    id?: number;
                                    email?: string;
                                };
                                decidedBy?: {
                                    id?: number;
                                    email?: string;
                                } | null;
                            }[];
                            page?: number;
                            pageSize?: number;
                            total?: number;
                            pending?: number;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/appeals/{appealId}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Accept or reject an appeal (TA) */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    appealId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @enum {string} */
                        status: "accepted" | "rejected";
                        /** @description 1 to 2000 characters, not counting whitespace at both ends. */
                        response: string;
                    };
                };
            };
            responses: {
                /** @description Default Response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            id?: number;
                            submissionId?: number;
                            constraint?: {
                                code?: string;
                                text?: string;
                                deduction?: number;
                            };
                            reason?: string;
                            /** @enum {string} */
                            status?: "pending" | "accepted" | "rejected";
                            createdAt?: string;
                            response?: string | null;
                            decidedAt?: string | null;
                            student?: {
                                id?: number;
                                email?: string;
                            };
                            decidedBy?: {
                                id?: number;
                                email?: string;
                            } | null;
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "4XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
                /** @description Problem details (RFC 9457) */
                "5XX": {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            type?: string;
                            title?: string;
                            status?: number;
                            detail?: string;
                            errors?: {
                                pointer?: string;
                                parameter?: string;
                                detail?: string;
                            }[];
                        };
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: never;
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
