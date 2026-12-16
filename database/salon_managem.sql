
CREATE DATABASE IF NOT EXISTS salon_manager
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE salon_manager;

-- 1. SALAO
CREATE TABLE salao (
    id_salao INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL
) ENGINE=InnoDB;


-- 2. CLIENTE
CREATE TABLE cliente (
    id_cliente INT AUTO_INCREMENT PRIMARY KEY,
    id_salao INT NOT NULL,
    nome VARCHAR(150) NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    observacao TEXT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,

    UNIQUE KEY uq_cliente_salao (id_cliente, id_salao),

    CONSTRAINT fk_cliente_salao
        FOREIGN KEY (id_salao)
        REFERENCES salao(id_salao)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB;


-- 3. PROFISSIONAL
CREATE TABLE profissional (
    id_profissional INT AUTO_INCREMENT PRIMARY KEY,
    id_salao INT NOT NULL,
    nome VARCHAR(150) NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    observacao TEXT NULL,
    percentual_remuneracao DECIMAL(5,2) NOT NULL DEFAULT 100.00,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,

    UNIQUE KEY uq_profissional_salao (id_profissional, id_salao),

    CONSTRAINT fk_profissional_salao
        FOREIGN KEY (id_salao)
        REFERENCES salao(id_salao)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB;


-- 4. PROCEDIMENTO
CREATE TABLE procedimento (
    id_procedimento INT AUTO_INCREMENT PRIMARY KEY,
    id_salao INT NOT NULL,
    nome VARCHAR(150) NOT NULL,

    UNIQUE KEY uq_procedimento_nome_salao (id_salao, nome),

    UNIQUE KEY uq_procedimento_salao (id_procedimento, id_salao),

    CONSTRAINT fk_procedimento_salao
        FOREIGN KEY (id_salao)
        REFERENCES salao(id_salao)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB;


-- 5. AGENDAMENTO
CREATE TABLE agendamento (
    id_agendamento INT AUTO_INCREMENT PRIMARY KEY,
    id_salao INT NOT NULL,
    id_cliente INT NOT NULL,
    data DATE NOT NULL,
    data_conclusao DATETIME NULL,
    horario_inicio TIME NOT NULL,
    horario_fim TIME NOT NULL,
    valor_total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    percentual_sinal DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    valor_sinal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    status ENUM(
        'nao_iniciado',
        'em_andamento',
        'concluido',
        'cancelado'
    ) NOT NULL DEFAULT 'nao_iniciado',
    observacao TEXT NULL,

    UNIQUE KEY uq_agendamento_salao (id_agendamento, id_salao),

    CONSTRAINT fk_agendamento_salao
        FOREIGN KEY (id_salao)
        REFERENCES salao(id_salao)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_agendamento_cliente
        FOREIGN KEY (id_cliente, id_salao)
        REFERENCES cliente(id_cliente, id_salao)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB;


-- 6. AGENDAMENTO_SERVICO
CREATE TABLE agendamento_servico (
    id_agendamento_servico INT AUTO_INCREMENT PRIMARY KEY,
    id_salao INT NOT NULL,
    id_agendamento INT NOT NULL,
    id_procedimento INT NOT NULL,
    id_profissional INT NOT NULL,
    nome_procedimento VARCHAR(150) NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    percentual_remuneracao DECIMAL(5,2) NOT NULL DEFAULT 100.00,

    CONSTRAINT fk_servico_agendamento
        FOREIGN KEY (id_agendamento, id_salao)
        REFERENCES agendamento(id_agendamento, id_salao)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT fk_servico_procedimento
        FOREIGN KEY (id_procedimento, id_salao)
        REFERENCES procedimento(id_procedimento, id_salao)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_servico_profissional
        FOREIGN KEY (id_profissional, id_salao)
        REFERENCES profissional(id_profissional, id_salao)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB;


-- 7. CONTA
CREATE TABLE conta (
    id_conta INT AUTO_INCREMENT PRIMARY KEY,
    id_agendamento INT NOT NULL UNIQUE,
    data_criacao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status ENUM(
        'pendente',
        'parcial',
        'quitado',
        'encerrado',
        'devolucao_pendente'
    ) NOT NULL DEFAULT 'pendente',
    CONSTRAINT fk_conta_agendamento
        FOREIGN KEY (id_agendamento)
        REFERENCES agendamento(id_agendamento)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;


-- 8. RECEBIMENTO
CREATE TABLE recebimento (
    id_recebimento INT AUTO_INCREMENT PRIMARY KEY,
    id_conta INT NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    tipo ENUM('sinal', 'pagamento') NOT NULL DEFAULT 'pagamento',
    data_recebimento DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    forma_pagamento ENUM(
        'pix',
        'dinheiro',
        'cartao_credito',
        'cartao_debito'
    ) NOT NULL,

    CONSTRAINT fk_recebimento_conta
        FOREIGN KEY (id_conta)
        REFERENCES conta(id_conta)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB;


-- 9. DEVOLUCAO
CREATE TABLE devolucao (
    id_devolucao INT AUTO_INCREMENT PRIMARY KEY,
    id_conta INT NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    status ENUM(
        'pendente',
        'realizada'
    ) NOT NULL DEFAULT 'pendente',
    data_criacao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_devolucao DATETIME NULL,

    CONSTRAINT fk_devolucao_conta
        FOREIGN KEY (id_conta)
        REFERENCES conta(id_conta)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB;
