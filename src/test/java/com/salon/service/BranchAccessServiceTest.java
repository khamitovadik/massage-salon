package com.salon.service;

import com.salon.entity.*;
import com.salon.repository.BranchRepository;
import com.salon.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Филиалы по желанию: при одной точке руководитель видит всё, как раньше */
class BranchAccessServiceTest {

    UserRepository users = mock(UserRepository.class);
    BranchRepository branches = mock(BranchRepository.class);
    BranchAccessService access = new BranchAccessService(users, branches);

    User admin = User.builder().id(5L).email("admin@x").role(Role.ADMIN).build();
    User master = User.builder().id(7L).email("m@x").role(Role.EMPLOYEE).build();
    Branch a = Branch.builder().id(1L).name("A").build();
    Branch b = Branch.builder().id(2L).name("B").build();

    @BeforeEach
    void setUp() {
        when(users.findByEmail("admin@x")).thenReturn(Optional.of(admin));
        when(users.findByEmail("m@x")).thenReturn(Optional.of(master));
        when(branches.findAllByManagers_IdOrderByIdAsc(5L)).thenReturn(List.of());
    }

    @Test
    void singleBranch_adminWithoutAssignmentSeesEverything() {
        when(branches.findAllByActiveTrueOrderByIdAsc()).thenReturn(List.of(a));
        assertNull(access.scope("admin@x", null));
        assertDoesNotThrow(() -> access.assertManages("admin@x", null));
        assertDoesNotThrow(() -> access.assertManages("admin@x", 1L));
    }

    @Test
    void severalBranches_adminLimitedToOwnBranches() {
        when(branches.findAllByActiveTrueOrderByIdAsc()).thenReturn(List.of(a, b));
        when(branches.findAllByManagers_IdOrderByIdAsc(5L)).thenReturn(List.of(a));
        assertEquals(Set.of(1L), access.scope("admin@x", null));
        assertThrows(AccessDeniedException.class, () -> access.scope("admin@x", 2L));
        assertThrows(AccessDeniedException.class, () -> access.assertManages("admin@x", 2L));
    }

    @Test
    void masterSeesOnlyOwnRecords() {
        when(branches.findAllByActiveTrueOrderByIdAsc()).thenReturn(List.of(a));
        Employee mine = Employee.builder().id(1L).user(master).branches(new HashSet<>()).build();
        Employee other = Employee.builder().id(2L).user(admin).branches(new HashSet<>()).build();
        assertTrue(access.canView("m@x", mine));
        assertFalse(access.canView("m@x", other));
    }
}
