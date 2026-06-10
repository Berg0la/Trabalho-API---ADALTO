const express = require("express")
const knex = require("knex")
const http_errors = require("http-errors")

const PORT = 3000
const HOSTNAME = "localhost"

const api = express()
api.use( express.json() )
api.use( express.urlencoded( { extended : true } ) )

const conn = knex( {
    client : "mysql" ,
    connection : {
        host : HOSTNAME ,
        user : "root" ,
        password : "" ,
        database : "bd_dsapi"
    }
} ) 

api.get( "/" , (req, res, next) => {
    res.json( { resposta : 'Seja bem-vindo(a) à nossa API' } )
} )



api.post( "/clientes" , (req, res, next) => {
    if( !req.body.nome ){
        return next( http_errors( 400 , "O campo nome é obrigatório." ) )
    }
    conn("clientes")
        .insert( req.body )
        .then( dados => {
            if( !dados ){
                return next( http_errors( 404 , "Erro ao cadastrar cliente"))
            }
            res.status(201).json( {
                resposta : "Cliente cadastrado com sucesso!" ,
                id : dados[0]
            } )
        } )
        .catch( next )
})



api.get( "/produtos" , (req, res, next) => {
    conn("produtos")
        .where( "quantidade", ">", 0 )
        .then( dados => res.json( dados ) )
        .catch( next )
})

api.post( "/produtos" , (req, res, next) => {
    if( !req.body.nome || req.body.preco === undefined || req.body.quantidade === undefined ){
        return next( http_errors( 400 , "Campos obrigatórios: nome, preco e quantidade." ) )
    }
    conn("produtos")
        .insert( req.body )
        .then( dados => {
            if( !dados ){
                return next( http_errors( 404 , "Erro ao criar produto"))
            }
            res.status(201).json( {
                resposta : "Produto criado com sucesso!" ,
                id : dados[0]
            } )
        } )
        .catch( next )
})

api.put( "/produtos/:id" , (req, res, next) => {
    const id = req.params.id
    conn("produtos")
        .where( "id" , id )
        .update( req.body )
        .then( dados => {
            if( !dados ){
                return next( http_errors( 404 , "Produto não encontrado." ))
            }
            res.status(200).json( {
                resposta : "Produto atualizado com sucesso!" 
            })
        } )
        .catch( next )
})

api.delete( "/produtos/:id" , (req, res, next) => {
    const id = req.params.id
    conn("produtos")
        .where( "id" , id )
        .delete()
        .then( dados => {
            if( !dados ){
                return next( http_errors( 404 , "Produto não encontrado." ))
            }
            res.status(200).json( {
                resposta : "Produto excluído com sucesso!"
            } )
        }  )
        .catch( next )
})

api.post( "/pedidos" , (req, res, next) => {
    const { cliente_id, endereco, itens } = req.body

    if ( !cliente_id || !endereco || !itens || !Array.isArray(itens) || itens.length === 0 ) {
        return next( http_errors( 400 , "Dados insuficientes para realizar o pedido." ) )
    }

    const horario = new Date()

    conn("pedidos")
        .insert({ horario, endereco, cliente_id })
        .then( async (pedidoDados) => {
            const pedido_id = pedidoDados[0]

            try {
                for (const item of itens) {
                    const produto = await conn("produtos").where("id", item.produto_id).first()

                    if (!produto) {
                        throw http_errors(404, `Produto com ID ${item.produto_id} não existe.`)
                    }
                    if (produto.quantidade < item.quantidade) {
                        throw http_errors(400, `Estoque insuficiente para o produto ID ${item.produto_id}.`)
                    }

                    await conn("pedidos_produtos").insert({
                        pedido_id,
                        produto_id: item.produto_id,
                        preco: produto.preco,
                        quantidade: item.quantidade
                    })

                    await conn("produtos")
                        .where("id", item.produto_id)
                        .update({ quantidade: produto.quantidade - item.quantidade })
                }

                res.status(201).json({
                    resposta: "Pedido realizado com sucesso!",
                    pedido_id
                })
            } catch (erroInterno) {
                next(erroInterno)
            }
        })
        .catch( next )
})

api.get( "/pedidos" , (req, res, next) => {
    const { cliente_id } = req.query
    let consulta = conn("pedidos")

    if (cliente_id) {
        consulta = consulta.where("cliente_id", cliente_id)
    }

    consulta
        .then( dados => res.json( dados ) )
        .catch( next )
})

api.use( (err, req, res, next) => {
    const status = err.status || 500
    res.status( status ).json( {
        erro: err.message || "Erro interno do servidor."
    } )
})

api.listen( PORT , ()=>{
    console.log( `Servidor rodando em: http://${HOSTNAME}:${PORT}`)
})