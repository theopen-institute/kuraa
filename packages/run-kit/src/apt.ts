// apt's package lists, fetched in a container image's build (0188).
//
// `apt-get update` takes a mirror it cannot reach as a warning: it says some
// lists "have been ignored, or old ones used instead" and ends well. The install
// after it then works from lists of which some are new and some as old as the
// base image, and can fail with nothing about the network in what it says
// ("held broken packages": curl wanting the libcurl of one, given the other's).

/**
 * A shell command updating apt's package lists, trying up to three times while
 * any could not be fetched (a mirror not reached, a mirror in the middle of a
 * sync), with a pause between that grows. After the third it goes on with what
 * it has, as a single `apt-get update` would: what fails then says why.
 * POSIX sh, for a Containerfile's RUN (`&&` after it) and for scripts run with
 * `set -eu`. apt before 2.1.16 does not know the option and ignores it.
 */
export const APT_UPDATE = 'for n in 1 2 3; do apt-get -o APT::Update::Error-Mode=any update && break; '
  + 'if [ "$n" = 3 ]; then echo "Some package lists could not be fetched: going on with the rest"; '
  + 'else echo "Some package lists could not be fetched: trying again"; sleep $((n * 15)); fi; done';
