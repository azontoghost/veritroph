\name{compute_sjfsi}
\alias{compute_sjfsi}
\title{Compute Nine-Boundary Safe and Just Food Sustainability Index}
\usage{
compute_sjfsi(df, alpha = 1.5, beta = 0.65, weights = c(1, 1, 1))
}
\arguments{
\item{df}{Data frame with affordability, MAR, retention, and 9 planetary boundary columns.}
\item{alpha}{Convex overshoot penalty exponent (default 1.5).}
\item{beta}{MAR vs physical retention weight (default 0.65).}
\item{weights}{Numeric vector of pillar weights.}
}
\description{
Evaluates the non-compensatory VERITROPH 3.0 SJ-FSI composite across 9 Earth-system boundaries.
}
\author{
Samuel Asumadu Sarkodie (El99Link Research and Technologies LTD, Kumasi, Ghana, ORCID: 0000-0001-5035-5983)
}
