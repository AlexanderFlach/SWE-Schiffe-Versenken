package com.battleship.backend.domain;

public enum Orientation {
    HORIZONTAL,
    VERTICAL;

    public Orientation toggled() {
        return this == HORIZONTAL ? VERTICAL : HORIZONTAL;
    }
}
