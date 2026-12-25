{smcl}
{* *! version 3.0.0 02dec2026}{...}
{title:Title}

{p2colset 5 24 26 2}{...}
{p2col:{bf:sjfsi_databank} {hline 2}}Load VERITROPH 3.0 Global Food Sustainability Databank{p_end}
{p2colreset}{...}

{title:Syntax}

{p 8 16 2}
{cmd:sjfsi_databank}, {opt file(string)} [{opt table(string)} {opt region(string)} {opt year(integer)} {opt clear}]

{title:Description}

{pstd}
{cmd:sjfsi_databank} imports versioned VERITROPH 3.0 databank tables (.dta or .csv) covering 243 countries
and territories across 2015-2024, applies publication labels, and returns summary scalars in {cmd:r()}.

{title:Author}

{pstd}
Samuel Asumadu Sarkodie (El99Link Research and Technologies LTD, Kumasi, Ghana)
Email: asumadusarkodiesamuel@yahoo.com | ORCID: https://orcid.org/0000-0001-5035-5983
{smcl}
