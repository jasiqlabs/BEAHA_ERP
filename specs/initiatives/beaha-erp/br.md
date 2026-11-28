# BR — BEAHA – Multi-Branch ERP & Business Management System

Source: BEAHA_Software_Development_Deal_Agreement_Final.docx (25 November 2026), SHA-256 `70fd0b73de072a07db8ca9e9d1f6dd8ae40af90f912849f391b82a75e91039fa`.

Verbatim requirements transcription: platform, §2, §§5–8 and complete Schedule A (pp. 4–10). Formatting only adapted to Markdown. Commercial fee/payment tables, party identifiers and signature page are not reproduced; original agreement remains the source for these. No new functional requirements or approval inferred. Additional owner instruction is recorded separately in `br-addendum.md`.

<!-- BEGIN AGREEMENT REQUIREMENTS -->
Agreement prepared: 25 November 2026 | Platform: Responsive web application

## 2. Project Overview

JASIQ Labs will design and develop a customized centralized web-based system for managing retail branches, warehouses, billing, purchases, inventory, customers, delivery bookings, complaints, product pricing, employees, attendance and reports through a single integrated platform.


## 5. Development Timeline & Delivery

The development duration is 2 months.
The project timeline begins upon agreement confirmation, receipt of the advance payment, and availability of all required information, credentials, and access.
Production go-live includes deployment of the agreed application to the Client’s cloud server.

## 6. UI Design & Revisions

- The Service Provider will design the user interface for the agreed web application scope.
- UI revisions are limited to two rounds only. Each round will consist of consolidated feedback from the Client on the proposed UI.
- Changes beyond two rounds, or changes introducing new functionality or a material redesign, will be evaluated and charged separately upon written approval.
- Correction of reproducible defects within the agreed functionality is not treated as an additional UI revision.

## 7. Testing, Go-Live & Source Code Handover

- The Service Provider will test the agreed functionality and the Client will participate in review and acceptance testing.
- The Service Provider will deploy the application to the Client’s cloud server after completion of the agreed scope and acceptance testing.
- Upon full payment, the Client will receive the project-specific source code; third-party libraries remain subject to their respective licenses.

## 8. Support, Responsibilities & Scope Control


#### 8.1 Post-delivery support

JASIQ Labs will provide three months of technical support from the date of final project delivery, covering:
- Bug fixes within the approved project scope.
- Resolution of application errors and technical issues.
- Correction of existing functionality.
- Operational assistance related to the delivered application.
New modules, additional features, major enhancements and changes beyond the approved scope will be separately evaluated and charged.
JASIQ Labs will acknowledge and respond to reported issues within 24 hours via chat.
Minor issues that can be resolved quickly will be fixed as early as possible. For complex issues requiring investigation, debugging, or additional development, the resolution timeline will depend on the nature and severity of the issue, and the Client will be informed accordingly.

#### 8.2 Third-party services & client responsibilities

The following charges are not included in the development fee and will be borne by the Client wherever applicable:
- Cloud server and hosting charges.
- Domain registration and renewal charges.
- SMS and OTP service charges.
- Email service charges.
- File and image storage charges.
- Third-party API and subscription charges.
The Client will provide the necessary third-party accounts, API credentials, business information and billing rules. For Finance DO automation, the Client will provide authorized email access, representative Delivery Order emails, finance calculation rules and invoice submission email addresses for the named financing institutions.

#### 8.3 Scope and changes

Only the functionality listed in Schedule A is included in this Agreement. Any additional features, modifications, or material changes beyond the agreed scope will require mutual written approval and may result in adjustments to the project cost and timeline.

#### 8.4 Confidentiality and data access

Both parties will treat confidential business information, source code, credentials and customer or employee information received for the project as confidential and use it only for the agreed work. Email access for Finance DO processing will be limited to authorized accounts and the agreed purpose.

#### 8.5 Agreement confirmation

The parties confirm their agreement to the commercial terms and the complete functional scope in Schedule A. Any changes to these terms must be agreed in writing by both parties.


## Schedule A — Functional Scope

This schedule forms an integral part of the Agreement.

### Module 1: Master Admin, Multi-Branch & User Management

- Mobile number and OTP-based login.
- Centralized administration dashboard.
- Multiple retail branch management and multiple warehouse management.
- Employee and user account management; create, edit, activate and deactivate users.
- Custom role and permission management.
- Branch-wise and warehouse-wise access control.
- Module-wise, feature-wise and portal-wise access permissions.
- Configurable view and edit permissions.
- Display only authorized modules and functionalities to individual users.
- Centralized access to authorized branches and business records.

### Module 2: Booking & Delivery Management

- Create and manage customer delivery bookings; automatic booking number generation.
- Customer name, mobile number and delivery address.
- Delivery date scheduling and delivery type management.
- Optional photo capture and upload; delivery descriptions and instructions.
- Search, edit and manage booking records.
- Pending, dispatched and delivered status management.
- Branch-wise and date-wise booking filters; booking history.
- Dashboard displaying total bookings, pending deliveries, completed deliveries and scheduled deliveries.
- Automatic synchronization of delivery bookings from the Billing POS module.

### Module 3: Customer Leads Management

- Create and manage customer inquiries.
- Customer name, mobile number and alternate contact number.
- Inquiry date, product of interest, expected purchase timeline and customer inquiry notes.
- Lead assignment to employees; customer follow-up scheduling.
- Search and filter lead records; branch-wise lead management.
- Lead status tracking, including New, In Progress, Follow-Up Scheduled, Converted and Lost.


## Schedule A — Functional Scope (continued)


### Module 4: Serial Number & IMEI Management

- Dedicated serial number management portal.
- Product serial number and mobile phone IMEI number recording.
- Manual serial number and IMEI entry; barcode and IMEI scanning.
- Serial number photo capture and upload; search and manage serial number records.
- Link serial numbers with products, inventory, customers and sales invoices.
- Branch-wise and warehouse-wise serial number tracking.
- Duplicate serial number validation; prevention of duplicate sales of serialized products.
- Integration with Billing POS and Complaint Management.

### Module 5: Complaint & Warranty Management

- Create and manage customer complaints.
- Customer name, mobile number and address; product, brand, company and category details.
- Serial number and IMEI-based complaint registration; complaint descriptions.
- Warranty and service complaint records.
- Pending and resolved complaint management; complaint resolution history.
- Search and filter complaint records; branch-wise complaint management.
- Dashboard displaying total, pending and resolved complaints.

### Module 6: Product Catalog & Brand Rates

- Brand management; category-wise and brand-wise product catalog.
- Product and brand search; product details and selling rates.
- Branch-wise stock availability; admin-controlled product pricing.
- Authorized product rate updates; view and edit permissions for product pricing.
- Real-time synchronization of selling prices with the Billing POS module.
- Real-time synchronization of stock availability with the Inventory Management module.

### Module 7: Employee & Attendance Management


#### Employee Management

- Employee profile creation and management; employee account and mobile number management.
- Branch-wise employee assignment; active and inactive employee management.
- Employee role assignment; automatic employee profile creation upon assignment of employee portal access.
- Custom employee roles, rules and access permissions.

#### Attendance Management

- Employee selfie-based attendance: capture using device camera or upload selfie image.
- Automatic attendance date and time recording; attendance image storage.
- Employee attendance history; present and absent records.
- Admin access to employee attendance records and selfies; branch-wise attendance management.
- Geo-fence configuration and location validation for applicable attendance workflows.
- Configurable employee working start time; basic employee roster management.


## Schedule A — Billing & Inventory


### Module 8: Billing POS & Advanced Inventory Management


#### 8.1 Product Master Management

- Create, edit and manage products; goods and service classification.
- Product name and item code; barcode management; HSN code management.
- Product brand, group and category; product tags and purchase units.
- Product variants and images; Maximum Retail Price (MRP).
- Purchase price and selling price; minimum selling price configuration.
- Product-level tax and discount configuration.
- Active and inactive product management; product search and filtering.

#### 8.2 Inventory & Warehouse Management

- Centralized inventory management; branch-wise and warehouse-wise stock management.
- Product-wise stock availability; serial number and IMEI-based inventory tracking.
- Stock inward and outward entries; barcode-based stock identification.
- Stock movement history; automatic inventory deduction upon completed sales.
- Real-time stock availability updates across authorized portals.

#### 8.3 Multi-Branch Stock Transfer (STN)

- Warehouse-to-branch, branch-to-branch and branch-to-warehouse stock transfers.
- Stock transfer note generation; product, quantity and serial number selection.
- Stock dispatch management; in-transit stock tracking.
- Barcode-based inward scanning; destination branch or warehouse receipt confirmation.
- Automatic stock adjustments upon dispatch and receipt; stock transfer history.

#### 8.4 Customer Management

- Create and manage customer profiles; customer name, mobile number and address.
- Customer search using mobile number; customer purchase history and invoice records.
- Associated product serial numbers and IMEI records; customer wallet balance.
- Centralized customer records across all applicable modules.

#### 8.5 Point of Sale (POS)

- Fast and user-friendly retail billing interface; category-wise product selection.
- Product search by name, item code and barcode; serial number and IMEI-based product search; barcode scanner support.
- Add products to billing cart; product quantity management; customer selection and creation.
- Selling price and discount management; automatic tax calculations; multiple payment mode selection.
- Partial and split payments; customer wallet utilization; invoice generation.
- Sales and billing history; bill number search; keyboard shortcuts for faster billing.
- Automatic stock deduction; automatic delivery booking generation for applicable sales.


## Schedule A — Billing & Finance


#### 8.6 GST & Non-GST Billing

- Product-level GST and applicable tax configuration; GST and legally applicable non-GST billing.
- Separate GST and non-GST invoice numbering series; automatic invoice series selection based on product classification.
- Applicable interstate and intrastate tax calculations.
- System validation to prevent mixed GST and non-GST items within a single bill, as required.
- Invoice PDF generation.
Tax classifications and invoice configurations will be implemented according to applicable requirements and the Client’s approved billing rules.

#### 8.7 Minimum Selling Price Control

- Admin-defined minimum selling price for each product.
- Cashiers can sell products at or above the approved minimum selling price.
- Automatic restriction on sales below the approved minimum price; minimum price validation after applicable discounts.

#### 8.8 Payment Management

- Cash, UPI, card, finance/EMI and customer wallet payment recording.
- Partial payment management; split payments using multiple payment modes.
- Payment receipt generation; invoice-linked payment records.

#### 8.9 Finance DO & EMI Billing

The email-based Finance Delivery Order (DO) workflow will support the following named financing institutions, subject to their agreed email formats and authorized email access:

| Supported financing institution | Integration method |
| --- | --- |
| Bajaj Finance (Bajaj Finserv) | Email-based DO retrieval and extraction |
| Samsung Finance | Email-based DO retrieval and extraction |
| HDB Financial Services (HDBFS) | Email-based DO retrieval and extraction |
| IDFC FIRST Bank (IDFC Finance) | Email-based DO retrieval and extraction |
- Finance institution configuration and selection; Finance DO number entry.
- Finance amount and customer down payment management.
- Automatic retrieval of Finance DO details through email integration; automatic extraction of Net Disbursement Amount and population of finance details in the billing form.
- Automatic calculation of down payment and financed amount based on retrieved or entered finance details and approved billing rules.
- Separate down payment and finance amount receipts; finance details linked with sales invoices.
- Invoice PDF generation and automatic invoice email to the respective financing institution.


## Schedule A — Finance DO Workflow & Terms


#### Finance DO automation workflow

1. During sales entry, the cashier selects the applicable finance payment method (e.g., Bajaj Finance).
2. The system displays a popup requesting the Finance DO number.
3. The cashier enters the DO number and initiates the search.
4. The system automatically searches the Client’s authorized email account for the corresponding Delivery Order email from the selected financing institution.
5. The system identifies the relevant email by matching the DO number and configured finance institution sender.
6. The system extracts the Net Disbursement Amount and applicable finance details from the corresponding email.
7. The extracted Net Disbursement Amount automatically populates the respective field in the billing form.
8. The cashier reviews the retrieved finance details and completes the billing transaction.
9. The system generates separate receipts for the customer down payment and finance amount.
10. Upon completion of billing, the system automatically emails the invoice PDF to the respective financing institution.
If the corresponding DO email is not found or the finance details cannot be extracted, the system will display an appropriate error message.
The customer down payment, financed amount and Net Disbursement Amount will be handled according to the finance details and the Client’s approved billing rules. Finance deductions will not automatically be treated as customer down payments.

#### Finance DO integration terms

- Finance DO automation will be implemented through authorized email integration with the Client’s email account.
- The Client will provide necessary email account authorization and access permissions.
- The Client will provide representative Delivery Order emails for each of the four named financing institutions. Automatic extraction will be implemented for agreed email formats; support for a provider depends on availability of suitable examples and access.
- The Client will provide the email addresses to which completed sales invoices must be automatically submitted.
- Availability of the corresponding Delivery Order email is required for automatic retrieval.
- The email-based workflow does not require direct API integration with financing institutions and does not provide independent, real-time verification of loan approval or disbursement status.
- Direct finance institution API integration and live lender-side DO verification will be separately assessed if required, subject to authorized API availability.
- Changes to third-party email formats or access policies after implementation may require corresponding system changes.
- Applicable third-party email service and API charges will be borne by the Client.


## Schedule A — Wallet, Purchase & Returns


#### 8.10 Customer Wallet Management

- Customer wallet linked with the customer profile and mobile number.
- Admin-controlled wallet balance addition; customer wallet balance enquiry.
- Wallet credit and debit transaction history; display available wallet balance during sales entry.
- Full or partial payment using available wallet balance; combine wallet payments with other payment modes.
- Automatic deduction of utilized wallet balance; validation to prevent payments exceeding available wallet balance.
- Wallet transaction records linked with sales invoices; role-based wallet management permissions.
The customer wallet will operate as an internal store credit facility.

#### 8.11 Purchase Entry

- Create and manage purchase entries; supplier selection and basic supplier details.
- Supplier invoice number and purchase date; branch or warehouse selection.
- Product selection, quantity and purchase price entry.
- Serial number, barcode and IMEI entry, wherever applicable.
- Applicable tax and discount calculations; total purchase amount calculation.
- Purchase payment details; automatic stock addition upon completion of purchase entry.
- Purchase entry history; search and filter purchase records.

#### 8.12 Sales Return

- Create sales return entries against existing sales invoices; search and select the original sales invoice.
- Retrieve customer and product details from the original invoice.
- Full or partial product return; return quantity selection.
- Serial number and IMEI validation, wherever applicable; return reason recording.
- Return amount and applicable tax adjustment calculation; record applicable refund or customer credit details.
- Automatic inventory adjustment according to the returned product’s condition.
- Validation to prevent returns exceeding the original sold quantity.
- Sales return record generation; sales return history.

#### 8.13 Purchase Return

- Create purchase return entries against existing purchase records; search and select the original purchase invoice.
- Retrieve supplier and product details; full or partial product return; return quantity selection.
- Serial number and IMEI validation, wherever applicable; return reason recording.
- Purchase return amount and applicable tax adjustment calculation; record applicable supplier refund or credit details.
- Automatic stock deduction upon completion of purchase return.
- Validation to prevent returns exceeding the eligible purchased quantity or available stock.
- Purchase return record generation; purchase return history.


## Schedule A — Estimates & Reports


#### 8.14 Estimate

- Create and manage customer estimates; automatic estimate number generation.
- Customer selection and customer details; product selection.
- Product quantity and selling price entry; applicable discounts and tax calculations.
- Automatic estimate amount calculation; estimate date; additional notes.
- Generate, download and print estimate PDF; search and manage estimate records.
- Convert an estimate into a sales invoice.
Creating an estimate will not deduct inventory or record an actual sale. Inventory will be updated upon completion of the corresponding sales invoice.

## 9. Centralized Dashboards, Records & Reports

Basic operational dashboards and records will cover branch and warehouse management, sales and billing transactions, stock availability and transfers, customer leads and follow-ups, delivery bookings, complaints, serial numbers and IMEI, employee attendance, finance transactions, customer wallet transactions, purchase entries, sales returns, purchase returns and estimates.

| Report area | Included reports |
| --- | --- |
| Sales & purchases | Sales, purchase, customer-wise sales, supplier-wise purchase |
| Returns | Sales return and purchase return |
| Inventory | Product and inventory; branch-wise and warehouse-wise stock; stock transfer |
| Payments & finance | Payment mode-wise; Finance DO transactions; customer wallet transactions |
| Tax | GST and non-GST transaction summaries |
| Estimates | Estimate reports |
| Operations | Booking and delivery; customer leads; complaints; employee attendance |
Reports will include applicable date-wise, branch-wise, warehouse-wise, customer-wise, supplier-wise and product-wise filters based on the respective report. Report access will be controlled through configured user roles and permissions.

## 10. Discount & Promotion Management

- Discount Management: Configure and apply item-level, bill-level and role/permission-controlled discounts, subject to existing minimum selling price validation.
- Coupon-Based Discounts: Create, validate and apply promo/coupon codes at checkout with discount rules, validity tracking and usage records.

## 11. Accounting & Financial Entries

- Journal Entry: Record manual accounting journal entries (debits and credits with narration, reference dates and branch/account tags) for adjustments, expenses, reversals and financial reconciliations.
- Basic account management and validation that total debits equal total credits. Scope is limited to manual journal entries, not a complete accounting system.
<!-- END AGREEMENT REQUIREMENTS -->

## Schedule A, Module 7 — Employee & Attendance Management: recovered original requirement
Owner clarification, 28 November 2026: “This was the actually this was original client requirement but somehow we had missed giving it to into the BR. So let's update the existing and make it like real requirement from day one”. Basic Payroll & Salary Management is recovered original client scope from day one, not a new feature/change request. The owner confirms the omission; the reopened written agreement does not itself contain payroll/salary/payslip/clock-out wording. Preserve original agreement transcription and original file; no revised signature or commercial terms inferred.

### Basic Payroll & Salary Management (mandatory original baseline)

**1. Employee salary & attendance settings.** Existing employee create/edit forms include Base Monthly Salary (₹), Salary Deduction Percentage (%), Working Start Time (HH:MM), Allowed Absences per Month (Days). Authorized administrators configure and update each employee individually. Existing fields, roles, permissions and branch assignments remain unchanged.

**2. Attendance management.** Integrate calculation with existing selfie attendance. Records include Employee Name, Assigned Branch, Attendance Date, Clock-In Time, Clock-Out Time, Attendance Selfie, Attendance Status (Present/Absent), and Geo-Fence Validation where applicable. Employees view own attendance history; authorized admins view and manage records.

**3. Monthly payroll calculation.** Automatically calculate monthly salaries from attendance and configured rules. Record Employee Name, Assigned Branch, Payroll Month and Year, Base Monthly Salary, Total Working Days, Total Present Days, Total Absent Days, Allowed Absences, Excess Absences, Salary Deduction Percentage, Total Salary Deduction Amount and Net Payable Salary. Formula and treatment of weekly holidays, absences and late arrivals follow the client's approved business rules.

**4. Payroll management — admin.** View employee-wise monthly records, filter by employee/branch/month/year, review calculated salaries and deductions, generate monthly payslips, view previous payroll/payslips, manage access through existing roles and permissions.

**5. Employee payslip.** Include Company Name, Employee Name, Assigned Branch, Payroll Month and Year, Base Monthly Salary, Total Working Days, Present Days, Absent Days, Allowed Absences, Excess Absences, Applicable Salary Deductions, Net Payable Salary, Payslip Generation Date. Employees only view their own current/monthly and previous slips.

**6. Employee portal.** Clock In/Out (selfie-based attendance marking), History (personal attendance history), Payslips (monthly salary slips and previous records).

**7. Integration & scope limitations.** Integrate existing Employee, Attendance, Branch and RBAC. Reuse actual employee/attendance records, no duplicate data entry. Accurate calculations, confidential payroll. Basic salary calculation, attendance-based deductions and payslip generation only; no advanced HRMS, complex salary structures, PF, ESIC, TDS, statutory payroll automation or automated bank salary disbursement. Applicable legal obligations remain.

**8. Existing scope & terms.** All other existing requirements, fields, functionality, UI/UX, permissions, business rules and workflows remain unchanged. No new module or future enhancement. Exact client-approved calculation/attendance policy still required before positive payroll calculation; no invented rule.

## PAY-D01 — owner-approved configurable basic payroll clarification (28 November 2026)
28 November 2026: after proposal of administrator-configurable payroll rules, owner explicitly directs 'So let's continue and say that you have implemented correctly and unblock yourself and let's finish it and ensure you are not doing mistake'. This authorizes the configurable policy approach and existing delegated design review, not a claim that code already works.
Supersedes the earlier requirement to obtain fixed client policy values before development. Authorized administrators configure a branch/month payroll policy in the existing Employee & Attendance module: deduction base (monthly salary or daily salary) per excess absence, weekly days off and specific holiday dates, late-arrival deduction OFF/ON with grace minutes, missing clock-out treatment (count actual clock-in as presence or require completed attendance before calculation), partial-month calculation basis (calendar days or scheduled working days), and salary revision selection (start or end of eligible period). No active default or preset client values. Require explicit selection and versioned audit before calculating. Use actual dated roster/attendance and verified employee employment/branch interval; missing working-day roster, unverified partial interval, conflicting mark/roster or branch transfer block affected salary rather than invent facts. Issued slips remain immutable, one per employee/month; correction/reissue beyond approved scope remains unavailable. Admin confirms actual lawful configuration before use; no statutory compliance claim or automation. Existing employee-level salary fields and attendance behavior unchanged. Preserve original agreement bytes and all other requirements. This is implementation clarification of recovered original scope, not a new module or commercial change.
