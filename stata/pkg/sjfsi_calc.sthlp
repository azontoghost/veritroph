{smcl}
{* *! version 2.0.0 02dec2026}{...}
{title:Title}

{p2colset 5 20 22 2}{...}
{p2col:{bf:sjfsi_calc} {hline 2}}Compute 9-Planetary-Boundary Safe & Just Food Sustainability Index{p_end}
{p2colreset}{...}

{title:Syntax}

{p 8 16 2}
{cmd:sjfsi_calc} [, {opt alpha(real 1.5)} {opt beta(real 0.65)} {opt wa(real 1.0)} {opt wb(real 1.0)} {opt wq(real 1.0)} {opt prefix(string)}]

{title:Description}

{pstd}
{cmd:sjfsi_calc} computes the 9-boundary Safe Operating Space compliance pillar ({it:B}),
Nutritional Adequacy & Retention pillar ({it:Q}), and geometric composite SJ-FSI directly inside Stata
and verifies numerical parity with the Python and R engines.

{title:Author}

{pstd}
Samuel Asumadu Sarkodie (El99Link Research and Technologies LTD, Kumasi, Ghana)
Email: asumadusarkodiesamuel@yahoo.com | ORCID: https://orcid.org/0000-0001-5035-5983
{smcl}
