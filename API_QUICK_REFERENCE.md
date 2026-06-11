# NestJS API - Quick Reference Guide

## Authentication

All endpoints require a JWT Bearer token in the `Authorization` header:

```bash
Authorization: Bearer <jwt_token>
```

To obtain a token:

```bash
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}

Response:
{
  "accessToken": "eyJhbGc...",
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "email": "user@example.com",
    "name": "John Doe",
    "role": "admin",
    "isActive": true,
    "image": null,
    "createdAt": "2024-01-15T10:30:00Z",
    "updatedAt": "2024-01-15T10:30:00Z"
  }
}
```

## Users Module

### List All Users (ADMIN only)

```bash
GET /api/users
Authorization: Bearer <token>

Response: Array of users
```

### Get User by ID

```bash
GET /api/users/:id
Authorization: Bearer <token>

Response:
{
  "id": "507f1f77bcf86cd799439011",
  "email": "john@example.com",
  "name": "John Doe",
  "role": "manager",
  "isActive": true,
  "image": "https://...",
  "lastLoginAt": "2024-01-15T10:30:00Z",
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z"
}
```

### Get User by Email

```bash
GET /api/users/by-email/john@example.com
Authorization: Bearer <token>

Response: User object
```

### Update User

```bash
PATCH /api/users/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "John Updated",
  "email": "newemail@example.com",
  "role": "cashier",
  "isActive": true,
  "image": "https://new-image.jpg"
}

Response: Updated user object
```

### Delete User (soft delete, ADMIN only)

```bash
DELETE /api/users/:id
Authorization: Bearer <token>

Response: 204 No Content
```

---

## Categories Module

### List All Categories

```bash
GET /api/categories
Authorization: Bearer <token>

Response:
[
  {
    "id": "507f1f77bcf86cd799439011",
    "name": "Bebidas",
    "description": "Bebidas frías y calientes",
    "isActive": true,
    "isForSale": true,
    "imageUrl": "https://...",
    "createdAt": "2024-01-15T10:30:00Z",
    "updatedAt": "2024-01-15T10:30:00Z"
  }
]
```

### Get Category by ID

```bash
GET /api/categories/:id
Authorization: Bearer <token>

Response: Category object
```

### Create Category (ADMIN, MANAGER)

```bash
POST /api/categories
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Bebidas",
  "description": "Bebidas frías y calientes",
  "isActive": true,
  "isForSale": true,
  "imageUrl": "https://..."
}

Response: Created category with id
```

### Update Category (ADMIN, MANAGER)

```bash
PATCH /api/categories/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Updated Name",
  "isActive": false
}

Response: Updated category object
```

### Delete Category (ADMIN, MANAGER)

```bash
DELETE /api/categories/:id
Authorization: Bearer <token>

Response: 204 No Content
```

---

## Tables Module

### List All Tables (with optional status filter)

```bash
GET /api/tables
GET /api/tables?status=OCCUPIED
GET /api/tables?status=ISAVAILABLE
Authorization: Bearer <token>

Available statuses: PREPARING, ISAVAILABLE, OCCUPIED, RESERVED, CLEANING

Response: Array of tables
```

### Get Table by ID

```bash
GET /api/tables/:id
Authorization: Bearer <token>

Response:
{
  "id": "507f1f77bcf86cd799439011",
  "name": "Mesa 1",
  "number": 1,
  "capacity": 4,
  "status": "ISAVAILABLE",
  "isAvailable": true,
  "orderId": null,
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z"
}
```

### Create Table (ADMIN, MANAGER)

```bash
POST /api/tables
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Mesa 5",
  "number": 5,
  "capacity": 6,
  "status": "ISAVAILABLE"
}

Response: Created table with id
```

### Update Table (ADMIN, MANAGER)

```bash
PATCH /api/tables/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Mesa 5 VIP",
  "capacity": 8
}

Response: Updated table object
```

### Update Table Status - CRITICAL (ADMIN, MANAGER, WAITER)

**This endpoint is critical for table management. All 3 fields must be updated together to avoid the "red table" bug.**

```bash
PATCH /api/tables/:id/status
Authorization: Bearer <token>
Content-Type: application/json

{
  "status": "OCCUPIED",
  "isAvailable": false,
  "orderId": "order-id-123"
}

Response: Updated table object
```

**Common Scenarios:**

Occupy a table:

```json
{
  "status": "OCCUPIED",
  "isAvailable": false,
  "orderId": "order-123"
}
```

Release a table:

```json
{
  "status": "ISAVAILABLE",
  "isAvailable": true,
  "orderId": null
}
```

Set table for cleaning:

```json
{
  "status": "CLEANING",
  "isAvailable": false,
  "orderId": null
}
```

### Delete Table (ADMIN, MANAGER)

```bash
DELETE /api/tables/:id
Authorization: Bearer <token>

Response: 204 No Content
```

---

## Customers Module

### List All Customers

```bash
GET /api/customers
Authorization: Bearer <token>

Response:
[
  {
    "id": "507f1f77bcf86cd799439011",
    "name": "Juan Pérez",
    "email": "juan@example.com",
    "phone": "+58123456789",
    "address": "Calle 5, Apt 10",
    "identificationId": "12345678",
    "identificationType": "V",
    "rif": "J-12345678-9",
    "isActive": true,
    "linkedUserId": null,
    "memberAction": "00590",
    "memberCreditLimit": 10000,
    "memberCreditUsed": 2500,
    "memberCreditMonthsPaid": 10,
    "createdAt": "2024-01-15T10:30:00Z",
    "updatedAt": "2024-01-15T10:30:00Z"
  }
]
```

### Get Customer by ID

```bash
GET /api/customers/:id
Authorization: Bearer <token>

Response: Customer object
```

### Search Customers

```bash
GET /api/customers/search?q=Juan
Authorization: Bearer <token>

# Searches in: name, email, phone
# Case-insensitive regex search

Response: Array of matching customers
```

### Find Customers by Member Action

```bash
GET /api/customers/by-member/00590
Authorization: Bearer <token>

Response: Array of customers with that member action
```

### Create Customer

```bash
POST /api/customers
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Juan Pérez",
  "email": "juan@example.com",
  "phone": "+58123456789",
  "address": "Calle 5, Apt 10",
  "identificationId": "12345678",
  "identificationType": "V",
  "rif": "J-12345678-9",
  "linkedUserId": "user-id-123",
  "memberAction": "00590",
  "memberCreditLimit": 10000,
  "memberCreditUsed": 0,
  "memberCreditMonthsPaid": 12
}

Response: Created customer with id
```

### Update Customer

```bash
PATCH /api/customers/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "phone": "+58987654321",
  "memberCreditUsed": 3000
}

Response: Updated customer object
```

### Delete Customer (ADMIN, MANAGER)

```bash
DELETE /api/customers/:id
Authorization: Bearer <token>

Response: 204 No Content
```

---

## Error Responses

All endpoints return standard error responses:

```json
{
  "statusCode": 404,
  "message": "Usuario con id 507f1f77bcf86cd799439011 no encontrado",
  "error": "Not Found"
}
```

Common status codes:

- `200` - Success (GET, PATCH)
- `201` - Created (POST)
- `204` - No Content (DELETE)
- `400` - Bad Request (validation error)
- `401` - Unauthorized (missing/invalid token)
- `403` - Forbidden (insufficient role)
- `404` - Not Found
- `500` - Internal Server Error

---

## Role-Based Access Control

### Roles:

- `admin` - Full access to all endpoints
- `manager` - Can create/update/delete categories, tables, customers
- `cashier` - Can update table status
- `waiter` - Can update table status
- `kitchen` - Limited access
- `customer` - Limited access

### Permission Matrix:

| Endpoint                 | Anonymous | Customer | Waiter | Cashier | Manager | Admin |
| ------------------------ | --------- | -------- | ------ | ------- | ------- | ----- |
| GET /users               | ❌        | ❌       | ❌     | ❌      | ❌      | ✅    |
| POST /categories         | ❌        | ❌       | ❌     | ❌      | ✅      | ✅    |
| PATCH /tables/:id/status | ❌        | ❌       | ✅     | ✅      | ✅      | ✅    |
| DELETE /customers/:id    | ❌        | ❌       | ❌     | ❌      | ✅      | ✅    |
| GET /customers           | ❌        | ✅       | ✅     | ✅      | ✅      | ✅    |

---

## Testing with cURL

```bash
# Login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"password"}'

# List users (ADMIN only)
curl -X GET http://localhost:3000/api/users \
  -H "Authorization: Bearer <token>"

# Create category
curl -X POST http://localhost:3000/api/categories \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Bebidas","description":"Drinks","isForSale":true}'

# Update table status
curl -X PATCH http://localhost:3000/api/tables/507f1f77bcf86cd799439011/status \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"status":"OCCUPIED","isAvailable":false,"orderId":"order-123"}'

# Search customers
curl -X GET "http://localhost:3000/api/customers/search?q=Juan" \
  -H "Authorization: Bearer <token>"
```

---

## Swagger Documentation

View all endpoints with Swagger UI:

```
http://localhost:3000/api-docs
```

This provides an interactive interface to test all endpoints.
