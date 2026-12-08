# Crystal Reports demo setup

Requirement 20 calls for an SAP Crystal Reports report. CashFlow exports account-scoped monthly XML that matches `CashFlow.xsd`. The Windows exporter binds those records to a Crystal `.rpt` and produces the PDF using SAP's runtime. This folder includes synthetic CSV for a data-independent demo. The `.rpt` design and PDF export still require a Windows machine with SAP Crystal Reports.

1. On Windows, put `schema.ini` and `cashflow-report.csv` in the same directory. For live data, in CashFlow open **Transactions → Advanced features**, enter a month, and select **Copy CSV report**. Save the clipboard text directly as UTF-8 `cashflow-report.csv` in that directory.
2. Create a Windows Text/CSV ODBC DSN using the driver bitness that matches your Crystal Reports installation. Point the DSN at this directory. If the Text driver is unavailable, install a supported driver for the designer and verify it lists the CSV as a table.
3. In Crystal Reports, create a Standard Report. Under **Database Expert → Create New Connection → ODBC (RDO)**, select the DSN and the CSV table. Confirm that `amount` is numeric and `date` is a date before creating formulas. Use **Database → Verify Database** after a datasource or driver change.
4. In the Details section, add date, type, category, amount, and description. Add report formulas for income and expense. In the formula editor, insert the actual table-qualified fields for `type` and `amount`. Use `If [type field] = "income" Then [amount field] Else 0` for `IncomeAmount` and the same expression with `"expense"` for `ExpenseAmount`.
5. Place `Sum({@IncomeAmount})`, `Sum({@ExpenseAmount})`, and their difference in the Report Footer. For the bundled fixture, verify 3 records, income 20,000, expense 1,500.50, and balance 18,499.50.
6. Save the design as `CashFlowMonthly.rpt`, refresh the data, and export to PDF from Crystal Reports. Use the synthetic fixture for version control or submission copies that must be shareable.

[Supported SAP Crystal Reports for Visual Studio platforms](https://assets.cdn.sap.com/sapcom/docs/2016/06/f871031e-757c-0010-82c7-eda71af511fa.pdf)

## Windows SDK export from CashFlow XML or CSV

Create a separate Crystal design using the **ADO.NET (XML)** connection and `CashFlow.xsd` as the schema, then select its `Transactions` table. Add detail fields and footer formulas as described above, then save the design as `CashFlowMonthly.rpt`. The ODBC design described earlier can export from the Designer directly. Use the ADO.NET design with the script below.

Use Windows PowerShell matching the installed SAP Crystal Reports for Visual Studio runtime bitness. Pass the directory containing `CrystalDecisions.CrystalReports.Engine.dll` as `-CrystalBin`.

In CashFlow, open **Transactions → Advanced features**, enter the report month, and select **Save Crystal Reports data (.xml)**. Transfer the XML to the Windows computer running Crystal Reports. Run the exporter with the ADO.NET report design and the saved XML.

```powershell
.\Export-CashFlowCrystalPdf.ps1 -Report .\CashFlowMonthly.rpt -Xml .\cashflow-2026-11.xml -Output .\CashFlowMonthly.pdf -CrystalBin 'C:\Path\To\Crystal\Assemblies'
```

For a demo with known totals, use the bundled synthetic CSV instead.

```powershell
.\Export-CashFlowCrystalPdf.ps1 -Report .\CashFlowMonthly.rpt -Csv .\cashflow-report.csv -Output .\CashFlowMonthly.pdf -CrystalBin 'C:\Path\To\Crystal\Assemblies'
```

The script loads the selected input into a typed DataSet and calls SAP's PDF exporter. [SAP ReportDocument PDF export](https://help.sap.com/docs/SAP_CRYSTAL_REPORTS%2C_DEVELOPER_VERSION_FOR_MICROSOFT_VISUAL_STUDIO/0d6684e153174710b8b2eb114bb7f843/45acc0016e041014910aba7db0e91070.html)
