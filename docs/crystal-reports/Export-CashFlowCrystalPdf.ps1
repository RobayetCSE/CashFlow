[CmdletBinding(DefaultParameterSetName = 'Csv')]
param(
    [Parameter(Mandatory = $true)][string]$Report,
    [Parameter(Mandatory = $true, ParameterSetName = 'Csv')][string]$Csv,
    [Parameter(Mandatory = $true, ParameterSetName = 'Xml')][string]$Xml,
    [Parameter(Mandatory = $true)][string]$Output,
    [Parameter(Mandatory = $true)][string]$CrystalBin
)
$ErrorActionPreference = 'Stop'
foreach ($assembly in @('Shared', 'ReportSource', 'CrystalReports.Engine')) {
    $name = if ($assembly -eq 'CrystalReports.Engine') { 'CrystalDecisions.CrystalReports.Engine.dll' }
            else { "CrystalDecisions.$assembly.dll" }
    Add-Type -Path (Join-Path $CrystalBin $name)
}

$data = New-Object System.Data.DataSet
try {
    $data.ReadXmlSchema((Join-Path $PSScriptRoot 'CashFlow.xsd'))
    if ($PSCmdlet.ParameterSetName -eq 'Xml') {
        $xmlPath = (Resolve-Path -LiteralPath $Xml).Path
        $reader = [System.Xml.XmlReader]::Create($xmlPath)
        try {
            $null = $reader.MoveToContent()
            if ($reader.Name -cne 'CashFlow' -or $reader.NamespaceURI) {
                throw 'Expected a CashFlow XML data file.'
            }
            $null = $data.ReadXml($reader, [System.Data.XmlReadMode]::IgnoreSchema)
        } finally {
            $reader.Dispose()
        }
    } else {
        $table = $data.Tables['Transactions']
        $culture = [System.Globalization.CultureInfo]::InvariantCulture
        foreach ($record in @(Import-Csv -LiteralPath $Csv -Encoding UTF8)) {
            $row = $table.NewRow()
            $row['date'] = [datetime]::ParseExact($record.date, 'yyyy-MM-dd', $culture)
            $row['type'] = [string]$record.type
            $row['category_name'] = [string]$record.category_name
            $row['amount'] = [decimal]::Parse($record.amount, $culture)
            $row['description'] = [string]$record.description
            $table.Rows.Add($row)
        }
    }

    $document = New-Object CrystalDecisions.CrystalReports.Engine.ReportDocument
    try {
        $document.Load((Resolve-Path -LiteralPath $Report).Path)
        $document.SetDataSource($data)
        $outputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
        $document.ExportToDisk([CrystalDecisions.Shared.ExportFormatType]::PortableDocFormat, $outputPath)
        Write-Output $outputPath
    } finally {
        try { $document.Close() } finally { $document.Dispose() }
    }
} finally {
    $data.Dispose()
}
